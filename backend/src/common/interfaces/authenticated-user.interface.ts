import type { Permission, UserRole } from '../constants/permissions.js';

export interface JwtPayload {
  sub: string;
  jti: string;
  sid: string;
  role: UserRole;
  type: 'access' | 'refresh';
  fam?: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  permissions: Permission[];
  sessionId: string;
  clientId?: string;
  employeeId?: string;
  mustChangePassword: boolean;
  emailVerified: boolean;
}
