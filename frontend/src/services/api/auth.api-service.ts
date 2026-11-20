// ============================================================
// SmartSite AI – NestJS authentication provider
// ============================================================
// Implements the existing AuthProvider contract plus the two-step OTP and
// password-reset operations exposed by /api/v1/auth. Demo-only members are
// inert: no mock directory is ever consulted in API mode, and the backend id
// (a Mongo ObjectId) is kept as an opaque string, never mapped to a `u1`-style
// frontend id.
// ============================================================
import type { Permission, User, UserRole } from '@/types';
import { apiRequest } from '@/lib/api';
import { clearAccessToken, setAccessToken } from '@/lib/auth-token';
import {
  CAPTCHA_ACTIONS,
  getCaptchaToken,
  type CaptchaAction,
} from '@/lib/recaptcha';
import type { AuthProvider, AuthResult } from '@/services/mock/auth.mock-service';

export interface LoginChallenge {
  challengeId: string;
  expiresIn: number;
  resendCooldown: number;
  /** Masked by the backend; the plain address is never returned by the API. */
  email: string;
}

export interface ApiAuthResult extends AuthResult {
  challenge?: LoginChallenge;
  message?: string;
}

export interface ResendResult {
  success: boolean;
  error?: string;
  expiresIn?: number;
  resendCooldown?: number;
  resendsRemaining?: number;
}

export interface ResetChallengeResult {
  success: boolean;
  error?: string;
  message?: string;
}

export interface ResetTicketResult {
  success: boolean;
  error?: string;
  resetTicket?: string;
  expiresIn?: number;
}

/** Exact shape returned by UsersService.profile() (PublicUser). */
export interface ApiPublicUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: UserRole;
  status: string;
  avatar?: string;
  department?: string;
  jobTitle?: string;
  address?: string;
  assignedProjects: string[];
  clientId?: string;
  employeeId?: string;
  emailVerified: boolean;
  mustChangePassword: boolean;
  lastLogin?: string;
  createdAt: string;
  permissions: Permission[];
}

export interface AuthApiProvider extends AuthProvider {
  login(email: string, password: string): Promise<ApiAuthResult>;
  register(input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    phone?: string;
  }): Promise<ApiAuthResult>;
  verifyLoginOtp(challengeId: string, code: string): Promise<AuthResult>;
  resendLoginOtp(challengeId: string): Promise<ResendResult>;
  requestPasswordReset(email: string): Promise<ResetChallengeResult>;
  verifyResetOtp(challengeId: string, code: string): Promise<ResetTicketResult>;
  resetPassword(resetTicket: string, password: string): Promise<AuthResult>;
  me(): Promise<User>;
  logoutAsync(): Promise<void>;
}

const ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'DIRECTOR',
  'PROJECT_MANAGER',
  'SITE_MANAGER',
  'PROCUREMENT_MANAGER',
  'QHSE_MANAGER',
  'CLIENT',
];

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * Map the backend profile onto the existing frontend `User` type.
 * `id` stays an opaque Mongo ObjectId. The extra backend flags
 * (`emailVerified`, `mustChangePassword`, `employeeId`) are deliberately not
 * copied: adding them would tempt callers to look them up in demo mocks whose
 * identifiers live in a different namespace (`e1`, `u1`, ...).
 */
export function mapPublicUser(api: ApiPublicUser): User {
  const status: User['status'] =
    api.status === 'active' || api.status === 'inactive' || api.status === 'suspended'
      ? api.status
      : 'inactive';
  const role: UserRole = ROLES.includes(api.role) ? api.role : 'CLIENT';

  return {
    id: api.id,
    firstName: api.firstName,
    lastName: api.lastName,
    email: api.email,
    phone: api.phone ?? '',
    role,
    status,
    avatar: api.avatar,
    department: api.department,
    jobTitle: api.jobTitle,
    address: api.address,
    assignedProjects: Array.isArray(api.assignedProjects) ? api.assignedProjects : [],
    clientId: api.clientId,
    permissions: Array.isArray(api.permissions) ? api.permissions : [],
    createdAt: api.createdAt,
    lastLogin: api.lastLogin,
  };
}

async function sendCaptchaToken(action: CaptchaAction): Promise<string | undefined> {
  // With no public site key configured the helper returns undefined and the
  // backend (CAPTCHA disabled in development) accepts the request. Any failure
  // to mint a required token is surfaced as a normal form error.
  return getCaptchaToken(action);
}

async function logoutAsync(): Promise<void> {
  try {
    await apiRequest('/auth/logout', { method: 'POST', body: {} });
  } catch {
    // The local session is discarded even if the network call failed; the
    // server-side refresh cookie is cleared by the backend on success.
  } finally {
    clearAccessToken();
  }
}

export const authApiService: AuthApiProvider = {
  async login(email, password): Promise<ApiAuthResult> {
    clearAccessToken();
    try {
      const captchaToken = await sendCaptchaToken(CAPTCHA_ACTIONS.login);
      const data = await apiRequest<{
        otpRequired: boolean;
        challengeId: string;
        expiresIn: number;
        resendCooldown: number;
        email: string;
      }>('/auth/login', {
        method: 'POST',
        auth: false,
        // Invalid credentials are a 401 by design: never rotate a refresh
        // cookie in response to a failed login attempt.
        retryOn401: false,
        body: {
          email,
          password,
          ...(captchaToken ? { captchaToken } : {}),
        },
      });
      return {
        success: true,
        challenge: {
          challengeId: data.challengeId,
          expiresIn: data.expiresIn,
          resendCooldown: data.resendCooldown,
          email: data.email,
        },
      };
    } catch (error) {
      return { success: false, error: messageOf(error, 'Connexion impossible.') };
    }
  },

  async verifyLoginOtp(challengeId, code): Promise<AuthResult> {
    clearAccessToken();
    try {
      const data = await apiRequest<{
        user: ApiPublicUser;
        tokens: { accessToken: string };
      }>('/auth/verify-login-otp', {
        method: 'POST',
        auth: false,
        retryOn401: false,
        body: { challengeId, code },
      });
      setAccessToken(data.tokens.accessToken);
      return { success: true, user: mapPublicUser(data.user) };
    } catch (error) {
      return { success: false, error: messageOf(error, 'Code de connexion invalide.') };
    }
  },

  async resendLoginOtp(challengeId): Promise<ResendResult> {
    try {
      const data = await apiRequest<{
        sent: boolean;
        expiresIn: number;
        resendCooldown: number;
        resendsRemaining: number;
      }>('/auth/resend-otp', {
        method: 'POST',
        auth: false,
        retryOn401: false,
        body: { challengeId },
      });
      return { success: data.sent === true, ...data };
    } catch (error) {
      return { success: false, error: messageOf(error, "Impossible de renvoyer le code.") };
    }
  },

  async register(input): Promise<ApiAuthResult> {
    try {
      const captchaToken = await sendCaptchaToken(CAPTCHA_ACTIONS.register);
      const data = await apiRequest<{ registered: boolean; message: string; email: string }>(
        '/auth/register',
        {
          method: 'POST',
          auth: false,
          retryOn401: false,
          body: {
            firstName: input.firstName,
            lastName: input.lastName,
            email: input.email,
            password: input.password,
            phone: input.phone ?? '',
            ...(captchaToken ? { captchaToken } : {}),
          },
        },
      );
      // The backend intentionally returns no user and no tokens: registration
      // never signs the user in. The UI must redirect to login with this message.
      return { success: data.registered === true, message: data.message };
    } catch (error) {
      return { success: false, error: messageOf(error, 'Inscription impossible.') };
    }
  },

  async requestPasswordReset(email): Promise<ResetChallengeResult> {
    try {
      const captchaToken = await sendCaptchaToken(CAPTCHA_ACTIONS.forgotPassword);
      const data = await apiRequest<{ sent: boolean; message: string }>(
        '/auth/forgot-password',
        {
          method: 'POST',
          auth: false,
          retryOn401: false,
          body: { email, ...(captchaToken ? { captchaToken } : {}) },
        },
      );
      return { success: data.sent === true, message: data.message };
    } catch (error) {
      return { success: false, error: messageOf(error, 'Envoi du code impossible.') };
    }
  },

  async verifyResetOtp(challengeId, code): Promise<ResetTicketResult> {
    try {
      const data = await apiRequest<{ resetTicket: string; expiresIn: number }>(
        '/auth/verify-reset-otp',
        {
          method: 'POST',
          auth: false,
          retryOn401: false,
          body: { challengeId, code },
        },
      );
      return { success: true, resetTicket: data.resetTicket, expiresIn: data.expiresIn };
    } catch (error) {
      return { success: false, error: messageOf(error, 'Code de réinitialisation invalide.') };
    }
  },

  async resetPassword(resetTicket, password): Promise<AuthResult> {
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        auth: false,
        retryOn401: false,
        body: { resetTicket, password, confirm: password },
      });
      return { success: true };
    } catch (error) {
      return { success: false, error: messageOf(error, 'Réinitialisation impossible.') };
    }
  },

  async changePassword(userId, current, next): Promise<AuthResult> {
    // `userId` is ignored: the backend derives the actor from the bearer
    // token. Passing a frontend id here would be meaningless (and unsafe).
    void userId;
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: { currentPassword: current, newPassword: next, confirm: next },
      });
      return { success: true };
    } catch (error) {
      return { success: false, error: messageOf(error, 'Changement de mot de passe impossible.') };
    }
  },

  async me(): Promise<User> {
    const data = await apiRequest<{ user: ApiPublicUser; permissions: Permission[] }>('/auth/me');
    return mapPublicUser(data.user);
  },

  logoutAsync,

  async loginAsRole(): Promise<User | null> {
    // Demo shortcuts must not exist against a real backend: they would bypass
    // authentication and could hand an ObjectId to mock business services.
    return null;
  },

  startSession(user: User) {
    // Demo-only member of AuthProvider. API sessions are established only by
    // /auth/verify-login-otp (and rotated by /auth/refresh); no JWT is
    // synthesised here and nothing is written to localStorage.
    return { user, token: '', expiresAt: new Date(0).toISOString() };
  },

  getSession() {
    // Access tokens live in memory only; there is no synchronous persisted
    // session to restore. Bootstrap through me()/refresh instead.
    return null;
  },

  logout(): void {
    void logoutAsync();
  },
};
