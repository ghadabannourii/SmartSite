import { Body, Controller, Get, Headers, Ip, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  Permissions,
} from '../../common/decorators/index.js';
import { USER_ROLES, type UserRole } from '../../common/constants/permissions.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { AuditService } from '../audit/audit.service.js';
import {
  GroupRolePermissionsDto,
  ToggleRolePermissionDto,
  UpdateRolePermissionsDto,
} from './dto/roles.dto.js';
import { RolesService } from './roles.service.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';

@ApiTags('Roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(
    private readonly rolesService: RolesService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  @Permissions('permissions.read')
  list() {
    return this.rolesService.findAll();
  }

  @Get(':code')
  @Permissions('permissions.read')
  findOne(@Param('code') code: string) {
    if (!USER_ROLES.includes(code as UserRole)) throw BusinessException.notFound('Rôle');
    return this.rolesService.findByCode(code);
  }

  @Put(':code/permissions')
  @Permissions('permissions.update')
  async updatePermissions(
    @Param('code') code: string,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const role = await this.rolesService.updatePermissions(
      code as UserRole,
      dto.permissions,
      actor.id,
    );
    await this.auditService.record(
      {
        action: 'UPDATE',
        module: 'Permissions',
        resourceId: code,
        resourceType: 'Role',
        description: `Matrice des permissions mise à jour — ${code} (${dto.permissions.length} droits)`,
        severity: 'critical',
        after: { permissions: dto.permissions },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return role;
  }

  @Post(':code/permissions/toggle')
  @Permissions('permissions.update')
  async toggle(
    @Param('code') code: string,
    @Body() dto: ToggleRolePermissionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const current = await this.rolesService.permissionsFor(code as UserRole);
    const next = dto.enabled
      ? [...new Set([...current, dto.permission])]
      : current.filter((permission) => permission !== dto.permission);
    const role = await this.rolesService.updatePermissions(code as UserRole, next, actor.id);
    await this.auditService.record(
      {
        action: 'UPDATE',
        module: 'Permissions',
        resourceId: code,
        resourceType: 'Role',
        description: `Permission ${dto.permission} ${dto.enabled ? 'accordée' : 'retirée'} — ${code}`,
        severity: 'critical',
        after: { permission: dto.permission, enabled: dto.enabled },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return role;
  }

  @Post(':code/permissions/group')
  @Permissions('permissions.update')
  async group(
    @Param('code') code: string,
    @Body() dto: GroupRolePermissionsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const role = await this.rolesService.setGroupPermissions(
      code as UserRole,
      dto.permissions,
      dto.enabled,
      actor.id,
    );
    await this.auditService.record(
      {
        action: 'UPDATE',
        module: 'Permissions',
        resourceId: code,
        resourceType: 'Role',
        description: `Groupe de permissions ${dto.enabled ? 'activé' : 'désactivé'} — ${code}`,
        severity: 'critical',
        after: { enabled: dto.enabled, count: dto.permissions.length },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return role;
  }
}
