import type { User } from '@/types';
import { MOCK_USERS, DEMO_CREDENTIALS } from '@/mocks/users.mock';
import { sleep, storageGet, storageSet } from './storage.service';

const AUTH_KEY = 'auth_session';

export interface AuthSession {
  user: User;
  token: string;
  expiresAt: string;
}

export const authMockService = {
  async login(email: string, password: string): Promise<{ success: boolean; user?: User; error?: string }> {
    await sleep(600);
    const cred = DEMO_CREDENTIALS[email];
    if (!cred || cred.password !== password) {
      return { success: false, error: 'Email ou mot de passe incorrect.' };
    }
    const user = MOCK_USERS.find(u => u.id === cred.userId);
    if (!user) return { success: false, error: 'Utilisateur introuvable.' };
    if (user.status !== 'active') {
      return { success: false, error: 'Compte désactivé. Contactez l\'administrateur.' };
    }
    const session: AuthSession = {
      user,
      token: `mock_token_${user.id}_${Date.now()}`,
      expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(),
    };
    storageSet(AUTH_KEY, session);
    return { success: true, user };
  },

  async loginAsRole(role: string): Promise<User | null> {
    await sleep(300);
    const user = MOCK_USERS.find(u => u.role === role) ?? MOCK_USERS[0];
    const session: AuthSession = {
      user,
      token: `mock_token_${user.id}_${Date.now()}`,
      expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(),
    };
    storageSet(AUTH_KEY, session);
    return user;
  },

  getSession(): AuthSession | null {
    const session = storageGet<AuthSession | null>(AUTH_KEY, null);
    if (!session) return null;
    if (new Date(session.expiresAt) < new Date()) {
      storageSet(AUTH_KEY, null);
      return null;
    }
    return session;
  },

  logout(): void {
    storageSet(AUTH_KEY, null);
  },

  async updateProfile(userId: string, updates: Partial<User>): Promise<User> {
    await sleep(400);
    const session = storageGet<AuthSession | null>(AUTH_KEY, null);
    if (session && session.user.id === userId) {
      const updated = { ...session.user, ...updates };
      storageSet(AUTH_KEY, { ...session, user: updated });
      return updated;
    }
    throw new Error('Session non trouvée');
  },
};
