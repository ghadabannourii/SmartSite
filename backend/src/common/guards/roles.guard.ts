import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ROLES_KEY } from '../decorators/index.js';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface.js';
import type { UserRole } from '../constants/permissions.js';
import { BusinessException } from '../exceptions/business.exception.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user) return false;
    if (!roles.includes(user.role)) {
      throw BusinessException.forbidden(
        "Votre rôle ne permet pas d'accéder à cette ressource.",
      );
    }
    return true;
  }
}
