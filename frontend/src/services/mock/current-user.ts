// ============================================================
// SmartSite AI – Current demo user resolution for mock services
// ============================================================
import type { User } from '@/types';
import { storageGet } from './storage.service';

interface PersistedAuth {
  state?: {
    user?: User | null;
    isAuthenticated?: boolean;
  };
}

/** Returns the signed-in demo user, without importing a Zustand store into services. */
export function currentUser(): User | null {
  const auth = storageGet<PersistedAuth | null>('auth', null);
  if (!auth || auth.state?.isAuthenticated !== true) return null;
  const user = auth.state.user;
  return user && typeof user === 'object' && typeof user.id === 'string' ? user : null;
}

/** An explicit actor always wins; the signed-in demo user is only the default. */
export function currentUserId(explicitId?: string): string {
  return explicitId ?? currentUser()?.id ?? 'system';
}

export function currentUserRole(): string | undefined {
  return currentUser()?.role;
}
