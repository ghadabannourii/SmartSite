// ============================================================
// SmartSite AI – Auth Store (Zustand + localStorage)
// ============================================================
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User, UserRole, Permission } from '@/types';
import { usersMockService } from '@/services/mock/users.mock-service';
import { storageGet, storageSet } from '@/services/mock/storage.service';
import { usePermissionsStore, effectivePermissions } from '@/stores/permissions-store';

export const DEMO_PASSWORD = 'Demo@2026';

/** Self-service accounts keep their own password; seeded demo accounts use DEMO_PASSWORD. */
function savedPassword(email: string): string | undefined {
  return storageGet<Record<string, string>>('passwords', {})[email];
}
function rememberPassword(email: string, password: string): void {
  const map = storageGet<Record<string, string>>('passwords', {});
  storageSet('passwords', { ...map, [email]: password });
}

/** Stamp the user with the permissions currently granted by the live matrix. */
function hydrate(user: User): User {
  return { ...user, permissions: effectivePermissions(usePermissionsStore.getState(), user.role, user.id) };
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  // Actions
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (input: { firstName: string; lastName: string; email: string; password: string; phone?: string }) => Promise<{ success: boolean; error?: string }>;
  changePassword: (input: { current: string; next: string }) => Promise<{ success: boolean; error?: string }>;
  loginAsRole: (role: UserRole) => void;
  logout: () => void;
  updateUser: (updates: Partial<User>) => Promise<void>;
  refreshUser: () => void;
  // Permission helpers
  hasPermission: (permission: Permission) => boolean;
  hasAnyPermission: (permissions: Permission[]) => boolean;
  hasRole: (role: UserRole | UserRole[]) => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,

      login: async (email, password) => {
        // Demo authentication – replace with NestJS JWT in production
        await new Promise(r => setTimeout(r, 600));
        // Persisted directory, so accounts created in the admin screen can sign in too.
        const found = usersMockService.peekByEmail(email.trim());
        if (!found || (password !== DEMO_PASSWORD && savedPassword(found.email) !== password)) {
          return { success: false, error: 'Email ou mot de passe incorrect.' };
        }
        if (found.status !== 'active') {
          return { success: false, error: 'Compte désactivé. Contactez l\'administrateur.' };
        }
        set({ user: hydrate(found), isAuthenticated: true });
        return { success: true };
      },

      register: async ({ firstName, lastName, email, password, phone }) => {
        const clean = email.trim().toLowerCase();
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
          rememberPassword(clean, password);
          set({ user: hydrate(created), isAuthenticated: true });
          return { success: true };
        } catch (error) {
          return { success: false, error: error instanceof Error ? error.message : 'Inscription impossible.' };
        }
      },

      /**
       * Self-service password change: the current value must match DEMO_PASSWORD
       * or the per-email entry, then the new value replaces that entry.
       */
      changePassword: async ({ current, next }) => {
        const signedIn = get().user;
        if (!signedIn) return { success: false, error: 'Aucun compte connecté.' };
        await new Promise(r => setTimeout(r, 500));
        const saved = savedPassword(signedIn.email);
        if (current !== DEMO_PASSWORD && current !== saved) {
          return { success: false, error: 'Mot de passe actuel incorrect.' };
        }
        if (next.length < 8) {
          return { success: false, error: 'Le nouveau mot de passe doit contenir au moins 8 caractères.' };
        }
        if (next === current) {
          return { success: false, error: 'Le nouveau mot de passe doit différer de l\'actuel.' };
        }
        rememberPassword(signedIn.email, next);
        return { success: true };
      },

      loginAsRole: (role) => {
        const found = usersMockService.peekAll().find(u => u.role === role);
        if (found) set({ user: hydrate(found), isAuthenticated: true });
      },

      logout: () => {
        set({ user: null, isAuthenticated: false });
      },

      updateUser: async (updates) => {
        const current = get().user;
        if (!current) return;
        const saved = await usersMockService.update(current.id, updates);
        set({ user: hydrate(saved) });
      },

      /** Re-read the signed-in user after a matrix or override change. */
      refreshUser: () => {
        const current = get().user;
        if (!current) return;
        set({ user: hydrate(current) });
      },

      hasPermission: (permission) => {
        const { user } = get();
        if (!user) return false;
        // Live matrix (editable in Admin → Permissions), not the static seed.
        return effectivePermissions(usePermissionsStore.getState(), user.role, user.id).includes(permission);
      },

      hasAnyPermission: (permissions) => {
        const { user } = get();
        if (!user) return false;
        const held = effectivePermissions(usePermissionsStore.getState(), user.role, user.id);
        return permissions.some(p => held.includes(p));
      },

      hasRole: (role) => {
        const { user } = get();
        if (!user) return false;
        if (Array.isArray(role)) return role.includes(user.role);
        return user.role === role;
      },
    }),
    {
      name: 'smartsite_auth',
      partialize: (state) => ({ user: state.user, isAuthenticated: state.isAuthenticated }),
    }
  )
);

// ── Permission hook ────────────────────────────────────────────
export function usePermissions() {
  return {
    hasPermission: useAuthStore(s => s.hasPermission),
    hasAnyPermission: useAuthStore(s => s.hasAnyPermission),
    hasRole: useAuthStore(s => s.hasRole),
    user: useAuthStore(s => s.user),
  };
}
