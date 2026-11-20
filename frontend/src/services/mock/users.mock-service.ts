import type { User, PaginatedResult } from '@/types';
import { MOCK_USERS } from '@/mocks/users.mock';
import { permissionsMockService } from './permissions.mock-service';
import { auditMockService } from './audit.mock-service';
import { currentUserId } from './current-user';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const KEY = 'users';

function getUsers(): User[] {
  return storageGet<User[]>(KEY, MOCK_USERS, value => Array.isArray(value));
}

/** The platform must always keep at least one active SUPER_ADMIN. */
function assertLastAdmin(users: User[], target: User, changes: Partial<User>): void {
  if (target.role !== 'SUPER_ADMIN') return;
  const activeAdmins = users.filter(u => u.role === 'SUPER_ADMIN' && u.status === 'active');
  const demotes = (changes.role && changes.role !== 'SUPER_ADMIN') ||
    (changes.status && changes.status !== 'active');
  if (demotes && activeAdmins.length <= 1) {
    throw new Error('Impossible de désactiver ou modifier le dernier Super Administrateur actif.');
  }
}
function saveUsers(users: User[]): void {
  storageSet(KEY, users);
}

export const usersMockService = {
  /** Non-pending reads, used by the login screen and the audit traces. */
  peekAll(): User[] { return getUsers(); },
  peekByEmail(email: string): User | null {
    return getUsers().find(u => u.email.toLowerCase() === email.toLowerCase()) ?? null;
  },

  async list(params?: {
    page?: number;
    pageSize?: number;
    search?: string;
    role?: string;
    status?: string;
  }): Promise<PaginatedResult<User>> {
    await sleep();
    let data = getUsers();
    if (params?.search) {
      const q = params.search.toLowerCase();
      data = data.filter(u =>
        u.firstName.toLowerCase().includes(q) ||
        u.lastName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    }
    if (params?.role) data = data.filter(u => u.role === params.role);
    if (params?.status) data = data.filter(u => u.status === params.status);

    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    const sliced = data.slice((page - 1) * pageSize, page * pageSize);

    return { data: sliced, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getById(id: string): Promise<User | null> {
    await sleep();
    return getUsers().find(u => u.id === id) ?? null;
  },

  async create(payload: Omit<User, 'id' | 'createdAt' | 'permissions'>): Promise<User> {
    await sleep(500);
    const users = getUsers();
    if (users.some(u => u.email.toLowerCase() === payload.email.toLowerCase())) {
      throw new Error('Un utilisateur avec cet email existe déjà.');
    }
    const newUser: User = {
      ...payload,
      id: generateId('u'),
      permissions: permissionsMockService.rolePermissions(payload.role),
      createdAt: new Date().toISOString(),
    };
    saveUsers([...users, newUser]);
    auditMockService.logSync({
      userId: currentUserId(), action: 'CREATE', module: 'Users', resourceId: newUser.id,
      resourceType: 'User', description: `Utilisateur créé – ${newUser.email} (${newUser.role})`,
      severity: 'warning', after: { role: newUser.role, status: newUser.status },
    });
    return newUser;
  },

  async update(id: string, updates: Partial<User>): Promise<User> {
    await sleep(400);
    const users = getUsers();
    const idx = users.findIndex(u => u.id === id);
    if (idx === -1) throw new Error('Utilisateur introuvable.');
    const before = users[idx];
    assertLastAdmin(users, before, updates);
    if (updates.email && users.some((u, i) => i !== idx && u.email.toLowerCase() === updates.email!.toLowerCase())) {
      throw new Error('Un utilisateur avec cet email existe déjà.');
    }
    const updated: User = {
      ...users[idx],
      ...updates,
      id,
      permissions: updates.role
        ? permissionsMockService.rolePermissions(updates.role)
        : users[idx].permissions,
      updatedAt: new Date().toISOString(),
    } as User;
    users[idx] = updated;
    saveUsers(users);
    auditMockService.logSync({
      userId: currentUserId(), action: 'UPDATE', module: 'Users', resourceId: id,
      resourceType: 'User', description: `Utilisateur modifié – ${updated.email}`, severity: 'warning',
      before: { role: before.role, status: before.status },
      after: { role: updated.role, status: updated.status },
    });
    return updated;
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    const users = getUsers();
    const user = users.find(u => u.id === id);
    if (!user) throw new Error('Utilisateur introuvable.');
    assertLastAdmin(users, user, { status: 'inactive' });
    saveUsers(users.filter(u => u.id !== id));
    auditMockService.logSync({
      userId: currentUserId(), action: 'DELETE', module: 'Users', resourceId: id,
      resourceType: 'User', description: `Utilisateur supprimé – ${user.email}`, severity: 'critical',
    });
  },

  async toggleStatus(id: string): Promise<User> {
    await sleep(300);
    const users = getUsers();
    const user = users.find(u => u.id === id);
    if (!user) throw new Error('Utilisateur introuvable.');
    const newStatus = user.status === 'active' ? 'inactive' : 'active';
    assertLastAdmin(users, user, { status: newStatus });
    return this.update(id, { status: newStatus });
  },

  resetToDefaults(): void {
    storageSet(KEY, MOCK_USERS);
  },
};
