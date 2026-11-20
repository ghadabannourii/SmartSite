// ============================================================
// SmartSite AI – Mock authentication provider
// This is the ONLY demo auth implementation. A future HTTP provider
// must implement the same AuthProvider contract (see below).
// ============================================================
import type { User, UserRole } from '@/types';
import { MOCK_USERS } from '@/mocks/users.mock';
import { usersMockService } from './users.mock-service';
import { demoCredentials } from './password.service';
import { auditMockService } from './audit.mock-service';
import { storageGet, storageSet, storageRemove } from './storage.service';

/** Shared password for SEEDED demo accounts only, never for self-registered users. */
export const DEMO_PASSWORD = 'Demo@2026';
const AUTH_KEY = 'auth_session';
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
const SEEDED_EMAILS = new Set(MOCK_USERS.map(u => u.email.toLowerCase()));

export interface AuthResult {
  success: boolean;
  user?: User;
  error?: string;
}

/** Contract a future NestJS/JWT provider will implement. */
export interface AuthProvider {
  login(email: string, password: string): Promise<AuthResult>;
  loginAsRole(role: UserRole): Promise<User | null>;
  register(input: { firstName: string; lastName: string; email: string; password: string; phone?: string }): Promise<AuthResult>;
  changePassword(userId: string, current: string, next: string): Promise<AuthResult>;
  /** Opens a demo session for an already-authenticated user (e.g. after registration). */
  startSession(user: User): AuthSession;
  getSession(): AuthSession | null;
  logout(): void;
}

export interface AuthSession {
  user: User;
  token: string;
  expiresAt: string;
}

function newSession(user: User): AuthSession {
  return {
    user,
    token: `mock_token_${user.id}_${Date.now()}`,
    expiresAt: new Date(Date.now() + SESSION_DURATION_MS).toISOString(),
  };
}

async function verifyPassword(user: User, password: string): Promise<boolean> {
  if (SEEDED_EMAILS.has(user.email.toLowerCase())) return password === DEMO_PASSWORD;
  return demoCredentials.verify(user.email, password);
}

export const authMockService: AuthProvider = {
  async login(email, password): Promise<AuthResult> {
    const user = usersMockService.peekByEmail(email.trim());
    if (!user || !(await verifyPassword(user, password))) {
      return { success: false, error: 'Email ou mot de passe incorrect.' };
    }
    if (user.status !== 'active') {
      return { success: false, error: 'Compte désactivé. Contactez l\'administrateur.' };
    }
    storageSet(AUTH_KEY, newSession(user));
    auditMockService.logSync({
      userId: user.id, action: 'LOGIN', module: 'Auth', resourceId: user.id,
      resourceType: 'User', description: `Connexion de ${user.email}`, severity: 'info',
    });
    return { success: true, user };
  },

  async loginAsRole(role): Promise<User | null> {
    // Demo shortcuts must never bypass a deactivated account.
    const user = usersMockService.peekAll().find(u => u.role === role && u.status === 'active') ?? null;
    if (!user) return null;
    storageSet(AUTH_KEY, newSession(user));
    auditMockService.logSync({
      userId: user.id, action: 'LOGIN', module: 'Auth', resourceId: user.id,
      resourceType: 'User', description: `Connexion démonstration en tant que ${role}`, severity: 'info',
    });
    return user;
  },

  async register({ firstName, lastName, email, password, phone }): Promise<AuthResult> {
    const clean = email.trim().toLowerCase();
    if (password.length < 8) {
      return { success: false, error: 'Le mot de passe doit contenir au moins 8 caractères.' };
    }
    try {
      const created = await usersMockService.create({
        firstName,
        lastName,
        email: clean,
        phone: phone ?? '',
        role: 'CLIENT',
        status: 'active',
        assignedProjects: [],
      });
      await demoCredentials.set(clean, password);
      return { success: true, user: created };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Inscription impossible.' };
    }
  },

  async changePassword(userId, current, next): Promise<AuthResult> {
    const user = usersMockService.peekAll().find(u => u.id === userId);
    if (!user) return { success: false, error: 'Compte introuvable.' };
    if (!(await verifyPassword(user, current))) {
      return { success: false, error: 'Mot de passe actuel incorrect.' };
    }
    if (next.length < 8) {
      return { success: false, error: 'Le nouveau mot de passe doit contenir au moins 8 caractères.' };
    }
    if (next === current) {
      return { success: false, error: 'Le nouveau mot de passe doit différer de l\'actuel.' };
    }
    await demoCredentials.set(user.email, next);
    auditMockService.logSync({
      userId, action: 'UPDATE', module: 'Auth', resourceId: userId, resourceType: 'User',
      description: 'Mot de passe modifié', severity: 'warning',
    });
    return { success: true, user };
  },

  startSession(user: User): AuthSession {
    const session = newSession(user);
    storageSet(AUTH_KEY, session);
    return session;
  },

  getSession(): AuthSession | null {
    const session = storageGet<AuthSession | null>(AUTH_KEY, null, v =>
      typeof v === 'object' && v !== null && typeof (v as AuthSession).expiresAt === 'string'
    );
    if (!session) return null;
    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      storageRemove(AUTH_KEY);
      return null;
    }
    // Revalidate against the live directory: a disabled/deleted account loses access.
    const user = usersMockService.peekByEmail(session.user.email);
    if (!user || user.status !== 'active' || user.id !== session.user.id) {
      storageRemove(AUTH_KEY);
      return null;
    }
    return { ...session, user };
  },

  logout(): void {
    storageRemove(AUTH_KEY);
  },
};
