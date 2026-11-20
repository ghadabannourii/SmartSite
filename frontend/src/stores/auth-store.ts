// ============================================================
// SmartSite AI – Auth Store (Zustand + localStorage)
// UI-only session state; all demo authentication lives in the
// auth.mock-service provider so an HTTP provider can replace it.
// ============================================================
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User, UserRole, Permission } from '@/types';
import { authMockService, DEMO_PASSWORD } from '@/services/mock/auth.mock-service';
import { usersMockService } from '@/services/mock/users.mock-service';
import { usePermissionsStore, effectivePermissions } from '@/stores/permissions-store';

export { DEMO_PASSWORD };

/** Stamp the user with the permissions currently granted by the live matrix. */
function hydrate(user: User): User {
  return { ...user, permissions: effectivePermissions(usePermissionsStore.getState(), user.role, user.id) };
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  expiresAt?: string;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (input: { firstName: string; lastName: string; email: string; password: string; phone?: string }) => Promise<{ success: boolean; error?: string }>;
  changePassword: (input: { current: string; next: string }) => Promise<{ success: boolean; error?: string }>;
  loginAsRole: (role: UserRole) => Promise<boolean>;
  logout: () => void;
  updateUser: (updates: Partial<User>) => Promise<void>;
  refreshUser: () => void;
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
        const result = await authMockService.login(email, password);
        if (!result.success || !result.user) return { success: false, error: result.error };
        const session = authMockService.getSession();
        set({
          user: hydrate(result.user),
          isAuthenticated: true,
          expiresAt: session?.expiresAt,
        });
        return { success: true };
      },

      register: async (input) => {
        const result = await authMockService.register(input);
        if (!result.success || !result.user) return { success: false, error: result.error };
        const session = authMockService.startSession(result.user);
        set({ user: hydrate(result.user), isAuthenticated: true, expiresAt: session.expiresAt });
        return { success: true };
      },

      changePassword: async ({ current, next }) => {
        const signedIn = get().user;
        if (!signedIn) return { success: false, error: 'Aucun compte connecté.' };
        const result = await authMockService.changePassword(signedIn.id, current, next);
        return result.success ? { success: true } : { success: false, error: result.error };
      },

      loginAsRole: async (role) => {
        const user = await authMockService.loginAsRole(role);
        if (!user) return false;
        const session = authMockService.getSession();
        set({ user: hydrate(user), isAuthenticated: true, expiresAt: session?.expiresAt });
        return true;
      },

      logout: () => {
        authMockService.logout();
        set({ user: null, isAuthenticated: false, expiresAt: undefined });
      },

      updateUser: async (updates) => {
        const current = get().user;
        if (!current) return;
        if (updates.role && current.role === 'SUPER_ADMIN' && updates.role !== 'SUPER_ADMIN') {
          throw new Error('Le rôle SUPER_ADMIN ne peut pas être modifié.');
        }
        const saved = await usersMockService.update(current.id, updates);
        set({ user: hydrate(saved) });
      },

      refreshUser: () => {
        const current = get().user;
        if (!current) return;
        set({ user: hydrate(current) });
      },

      hasPermission: (permission) => {
        const { user, isAuthenticated } = get();
        if (!user || !isAuthenticated) return false;
        return effectivePermissions(usePermissionsStore.getState(), user.role, user.id).includes(permission);
      },

      hasAnyPermission: (permissions) => {
        const { user, isAuthenticated } = get();
        if (!user || !isAuthenticated) return false;
        const held = effectivePermissions(usePermissionsStore.getState(), user.role, user.id);
        return permissions.some(p => held.includes(p));
      },

      hasRole: (role) => {
        const { user, isAuthenticated } = get();
        if (!user || !isAuthenticated) return false;
        if (Array.isArray(role)) return role.includes(user.role);
        return user.role === role;
      },
    }),
    {
      name: 'smartsite_auth',
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
        expiresAt: state.expiresAt,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const session = authMockService.getSession();
        if (!session || !state.isAuthenticated || !state.user) {
          useAuthStore.setState({ user: null, isAuthenticated: false, expiresAt: undefined });
          return;
        }
        // The directory may have changed while the tab was closed.
        const live = session.user;
        useAuthStore.setState({ user: hydrate(live), isAuthenticated: true, expiresAt: session.expiresAt });
      },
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
