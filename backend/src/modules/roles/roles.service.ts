import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import {
  PERMISSIONS,
  ROLE_DEFINITIONS,
  ROLE_PERMISSIONS,
  USER_ROLES,
  type Permission,
  type UserRole,
} from '../../common/constants/permissions.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import { ROLE_MODEL, type Role, type RoleDocument } from './schemas/role.schema.js';

@Injectable()
export class RolesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(RolesService.name);

  constructor(@InjectModel(ROLE_MODEL) private readonly roleModel: Model<Role>) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.seedReferenceRoles();
  }

  /**
   * Idempotent reference-data seed. It only inserts missing system roles and
   * never overwrites an administrator's saved permission matrix.
   */
  async seedReferenceRoles(): Promise<void> {
    for (const definition of ROLE_DEFINITIONS) {
      await this.roleModel.updateOne(
        { code: definition.code },
        {
          $setOnInsert: {
            name: definition.name,
            description: definition.description,
            isSystem: definition.isSystem,
            permissions: ROLE_PERMISSIONS[definition.code],
          },
        },
        { upsert: true },
      );
    }
    this.logger.log(`Reference roles ready (${ROLE_DEFINITIONS.length} system roles).`);
  }

  async findAll(): Promise<RoleDocument[]> {
    const roles = await this.roleModel.find().lean();
    const order = new Map(USER_ROLES.map((code, index) => [code, index]));
    return roles.sort(
      (a, b) => (order.get(a.code as UserRole) ?? 99) - (order.get(b.code as UserRole) ?? 99),
    ) as unknown as RoleDocument[];
  }

  async findByCode(code: string): Promise<RoleDocument> {
    if (!USER_ROLES.includes(code as UserRole)) {
      throw BusinessException.notFound('Rôle');
    }
    const role = await this.roleModel.findOne({ code: code as UserRole }).lean();
    if (!role) throw BusinessException.notFound('Rôle');
    return role as unknown as RoleDocument;
  }

  /**
   * SUPER_ADMIN always holds the full catalog; this is the one invariant that
   * can never be edited through the permissions screen.
   */
  async permissionsFor(role: UserRole): Promise<Permission[]> {
    if (role === 'SUPER_ADMIN') return [...PERMISSIONS];
    const doc = await this.roleModel.findOne({ code: role }).select('permissions').lean();
    const stored = (doc?.permissions ?? []) as Permission[];
    const valid = stored.filter((permission) => PERMISSIONS.includes(permission));
    return valid.length > 0 ? valid : [...ROLE_PERMISSIONS[role]];
  }

  async updatePermissions(
    role: UserRole,
    permissions: string[],
    actorId: string,
  ): Promise<RoleDocument> {
    if (!USER_ROLES.includes(role)) throw BusinessException.notFound('Rôle');
    if (role === 'SUPER_ADMIN') {
      throw BusinessException.business(
        'Les droits du Super Administrateur ne peuvent pas être réduits.',
      );
    }

    const requested = new Set(permissions);
    const unknown = [...requested].filter(
      (permission) => !PERMISSIONS.includes(permission as Permission),
    );
    if (unknown.length > 0) {
      throw BusinessException.business(`Permissions inconnues : ${unknown.join(', ')}.`);
    }

    const updated = await this.roleModel.findOneAndUpdate(
      { code: role },
      {
        $set: {
          permissions: [...requested],
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { new: true },
    );
    if (!updated) throw BusinessException.notFound('Rôle');
    return updated as unknown as RoleDocument;
  }

  async setGroupPermissions(
    role: UserRole,
    permissions: string[],
    enabled: boolean,
    actorId: string,
  ): Promise<RoleDocument> {
    const current = await this.permissionsFor(role);
    const set = new Set<string>(current);
    for (const permission of permissions) {
      if (enabled) set.add(permission);
      else set.delete(permission);
    }
    return this.updatePermissions(role, [...set], actorId);
  }
}
