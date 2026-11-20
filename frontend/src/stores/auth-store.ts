// ============================================================
// SmartSite AI – Auth Store (Zustand + localStorage)
// UI-only session state; all demo authentication lives in the
// auth.mock-service provider so an HTTP provider can replace it.
// In API mode the source of truth for identity AND permissions is
// the NestJS backend (see permissionsFor() below).
// ============================================================
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User, UserRole, Permission } from '@/types';
import { isApiMode } from '@/lib/auth-config';
import { authApiService, type LoginChallenge } from '@/services/api/auth.api-service';
import { authMockService, DEMO_PASSWORD } from '@/services/mock/auth.mock-service';
import { usersService } from '@/services/users.service';
import { usePermissionsStore, effectivePermissions } from '@/stores/permissions-store';

export { DEMO_PASSWORD };

export interface ResetChallengeState {
  /** #F7: the reference is typed by the user from the emailed message only. */
  email?: string;
  resetTicket?: string;
  expiresIn?: number;
}

export type AuthActionResult = {
  success: boolean;
  error?: string;
  otpRequired?: boolean;
  message?: string;
  resendCooldown?: number;
  resendsRemaining?: number;
};

/**
 * Demo mode: the locally editable matrix is authoritative for UI gating.
 * API mode: only the permissions returned by the backend are used, so the UI
 * cannot display an action that the server would reject with 403.
 */
export function permissionsFor(user: User): Permission[] {
  if (isApiMode()) return user.permissions ?? [];
  return effectivePermissions(usePermissionsStore.getState(), user.role, user.id);
}

/** Stamp the user with the permissions of the active auth mode. */
export function hydrate(user: User): User {
  return { ...user, permissions: permissionsFor(user) };
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  expiresAt?: string;
  /** True while the API session (refresh cookie) is being verified on boot. */
  isRestoring: boolean;
  loginChallenge: LoginChallenge | null;
  resetChallenge: ResetChallengeState | null;
  login: (email: string, password: string) => Promise<AuthActionResult>;
  verifyLoginOtp: (code: string) => Promise<AuthActionResult>;
  resendLoginOtp: () => Promise<AuthActionResult>;
  cancelLoginOtp: () => void;
  restoreSession: () => Promise<boolean>;
  register: (input: { firstName: string; lastName: string; email: string; password: string; phone?: string }) => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  verifyResetOtp: (code: string, reference: string) => Promise<AuthActionResult>;
  resetPassword: (password: string) => Promise<AuthActionResult>;
  cancelPasswordReset: () => void;
  changePassword: (input: { current: string; next: string }) => Promise<AuthActionResult>;
  loginAsRole: (role: UserRole) => Promise<boolean>;
  logout: () => Promise<void>;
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
      isRestoring: isApiMode(),
      loginChallenge: null,
      resetChallenge: null,

      login: async (email, password) => {
        if (isApiMode()) {
          const result = await authApiService.login(email, password);
          if (!result.success) return { success: false, error: result.error };
          if (!result.challenge) {
            return { success: false, error: 'Le serveur n\'a pas demandé de code de connexion.' };
          }
          set({ loginChallenge: result.challenge });
          return { success: true, otpRequired: true };
        }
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

      verifyLoginOtp: async (code) => {
        const challenge = get().loginChallenge;
        if (!challenge) return { success: false, error: 'Aucune demande de connexion en cours.' };
        const result = await authApiService.verifyLoginOtp(challenge.challengeId, code);
        if (!result.success || !result.user) return { success: false, error: result.error };
        set({
          user: hydrate(result.user),
          isAuthenticated: true,
          expiresAt: undefined,
          isRestoring: false,
          loginChallenge: null,
        });
        return { success: true };
      },

      resendLoginOtp: async () => {
        const challenge = get().loginChallenge;
        if (!challenge) return { success: false, error: 'Aucune demande de connexion en cours.' };
        const result = await authApiService.resendLoginOtp(challenge.challengeId);
        if (!result.success) return { success: false, error: result.error };
        set({
          loginChallenge: {
            ...challenge,
            expiresIn: result.expiresIn ?? challenge.expiresIn,
            resendCooldown: result.resendCooldown ?? challenge.resendCooldown,
          },
        });
        return {
          success: true,
          resendCooldown: result.resendCooldown,
          resendsRemaining: result.resendsRemaining,
        };
      },

      cancelLoginOtp: () => set({ loginChallenge: null }),

      restoreSession: async () => {
        if (!isApiMode()) {
          set({ isRestoring: false });
          return get().isAuthenticated;
        }
        try {
          const user = await authApiService.me();
          set({ user: hydrate(user), isAuthenticated: true, isRestoring: false });
          return true;
        } catch {
          set({
            user: null,
            isAuthenticated: false,
            expiresAt: undefined,
            isRestoring: false,
          });
          return false;
        }
      },

      register: async (input) => {
        if (isApiMode()) {
          const result = await authApiService.register(input);
          if (!result.success) return { success: false, error: result.error };
          // No auto-login: the backend deliberately returns neither user nor tokens.
          return { success: true, message: result.message };
        }
        const result = await authMockService.register(input);
        if (!result.success || !result.user) return { success: false, error: result.error };
        const session = authMockService.startSession(result.user);
        set({ user: hydrate(result.user), isAuthenticated: true, expiresAt: session.expiresAt });
        return { success: true };
      },

      requestPasswordReset: async (email) => {
        const result = await authApiService.requestPasswordReset(email);
        if (!result.success) return { success: false, error: result.error };
        // #F7: the API response stays generic (anti-enumeration). The challenge
        // reference is read by the user in the email and entered explicitly.
        set({ resetChallenge: { email } });
        return { success: true, message: result.message };
      },

      verifyResetOtp: async (code, reference) => {
        // #F7: the reference comes exclusively from the email the user reads.
        // Validate its shape locally, but never fabricate or persist one.
        const challengeId = reference.trim();
        if (!/^[a-fA-F0-9]{24}$/.test(challengeId)) {
          return { success: false, error: 'Référence de réinitialisation invalide.' };
        }
        const result = await authApiService.verifyResetOtp(challengeId, code.trim());
        if (!result.success || !result.resetTicket) {
          return { success: false, error: result.error ?? 'Code invalide ou expiré.' };
        }
        set({
          resetChallenge: {
            ...get().resetChallenge,
            resetTicket: result.resetTicket,
            expiresIn: result.expiresIn,
          },
        });
        return { success: true };
      },

      resetPassword: async (password) => {
        const ticket = get().resetChallenge?.resetTicket;
        if (!ticket) return { success: false, error: 'Demande de réinitialisation invalide.' };
        const result = await authApiService.resetPassword(ticket, password);
        if (!result.success) return { success: false, error: result.error };
        set({ resetChallenge: null });
        return { success: true };
      },

      cancelPasswordReset: () => set({ resetChallenge: null }),

      changePassword: async ({ current, next }) => {
        const signedIn = get().user;
        if (!signedIn) return { success: false, error: 'Aucun compte connecté.' };
        if (isApiMode()) {
          const result = await authApiService.changePassword(signedIn.id, current, next);
          return result.success ? { success: true } : { success: false, error: result.error };
        }
        const result = await authMockService.changePassword(signedIn.id, current, next);
        return result.success ? { success: true } : { success: false, error: result.error };
      },

      loginAsRole: async (role) => {
        if (isApiMode()) return false; // demo shortcuts are disabled against the API
        const user = await authMockService.loginAsRole(role);
        if (!user) return false;
        const session = authMockService.getSession();
        set({ user: hydrate(user), isAuthenticated: true, expiresAt: session?.expiresAt });
        return true;
      },

      logout: async () => {
        if (isApiMode()) await authApiService.logoutAsync();
        else authMockService.logout();
        set({
          user: null,
          isAuthenticated: false,
          expiresAt: undefined,
          isRestoring: false,
          loginChallenge: null,
          resetChallenge: null,
        });
      },

      updateUser: async (updates) => {
        const current = get().user;
        if (!current) return;
        if (current.role === 'SUPER_ADMIN' && updates.role && updates.role !== 'SUPER_ADMIN') {
          throw new Error('Le rôle SUPER_ADMIN ne peut pas être modifié.');
        }
        // The facade keeps demo ids in MOCK_USERS and sends opaque ObjectIds to
        // PATCH /users in API mode; the two namespaces are never mixed.
        const saved = await usersService.update(current.id, updates);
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
        return permissionsFor(user).includes(permission);
      },

      hasAnyPermission: (permissions) => {
        const { user, isAuthenticated } = get();
        if (!user || !isAuthenticated) return false;
        const held = permissionsFor(user);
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
        if (isApiMode()) {
          // The access token was memory-only and is gone after a reload. Never
          // trust the persisted flag: restoreSession() verifies the cookie.
          useAuthStore.setState({
            user: null,
            isAuthenticated: false,
            expiresAt: undefined,
            isRestoring: true,
            loginChallenge: null,
            resetChallenge: null,
          });
          return;
        }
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
