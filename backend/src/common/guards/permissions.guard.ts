import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  ANY_PERMISSIONS_KEY,
  PERMISSIONS_KEY,
} from '../decorators/index.js';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface.js';
import type { Permission } from '../constants/permissions.js';
import { BusinessException } from '../exceptions/business.exception.js';

/**
 * Server-side RBAC. Hiding a React button is never a security control.
 * Permissions are resolved from the database on every authenticated request.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const anyOf = this.reflector.getAllAndOverride<Permission[]>(ANY_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if ((!required || required.length === 0) && (!anyOf || anyOf.length === 0)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user) {
      throw BusinessException.forbidden('Authentification requise.');
    }

    const held = new Set(user.permissions);
    if (required && required.length > 0 && !required.every((item) => held.has(item))) {
      throw BusinessException.forbidden(
        `Permission requise: ${required.filter((item) => !held.has(item)).join(', ')}`,
      );
    }
    if (anyOf && anyOf.length > 0 && !anyOf.some((item) => held.has(item))) {
      throw BusinessException.forbidden(
        `Une des permissions suivantes est requise: ${anyOf.join(', ')}`,
      );
    }
    return true;
  }
}
