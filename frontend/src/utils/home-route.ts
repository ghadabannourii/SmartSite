import type { User, UserRole } from '@/types';

/** Landing page after login and safe fallback after an authorization refusal. */
const HOME_ROUTES: Record<UserRole, string> = {
  SUPER_ADMIN: '/dashboard',
  DIRECTOR: '/dashboard',
  PROJECT_MANAGER: '/dashboard',
  SITE_MANAGER: '/dashboard',
  PROCUREMENT_MANAGER: '/procurement',
  QHSE_MANAGER: '/incidents',
  CLIENT: '/client/overview',
};

export function homePathFor(role: UserRole | undefined): string {
  return role ? HOME_ROUTES[role] ?? '/dashboard' : '/login';
}

export function homePathForUser(user: Pick<User, 'role'> | null | undefined): string {
  return user ? homePathFor(user.role) : '/login';
}
