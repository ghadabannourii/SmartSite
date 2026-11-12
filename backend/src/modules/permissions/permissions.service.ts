import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import {
  PERMISSION_DEFINITIONS,
  PERMISSION_GROUP_LABELS,
  PERMISSIONS,
  type Permission,
  type UserRole,
} from '../../common/constants/permissions.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { toObjectId } from '../../common/utils/mongo.util.js';
import { RolesService } from '../roles/roles.service.js';
import {
  USER_PERMISSION_OVERRIDE_MODEL,
  type UserPermissionOverride,
} from './schemas/user-permission-override.schema.js';

export interface EffectivePermissions {
  permissions: Permission[];
  inherited: Permission[];
  granted: Permission[];
  revoked: Permission[];
}

@Injectable()
export class PermissionsService {
  constructor(
    private readonly rolesService: RolesService,
    @InjectModel(USER_PERMISSION_OVERRIDE_MODEL)
    private readonly overrideModel: Model<UserPermissionOverride>,
  ) {}

  catalog() {
    return {
      permissions: PERMISSION_DEFINITIONS,
      groups: Object.entries(PERMISSION_GROUP_LABELS).map(([key, label]) => ({
        key,
        label,
        permissions: PERMISSION_DEFINITIONS.filter((item) => item.group === key),
      })),
      total: PERMISSIONS.length,
    };
  }

  async matrix() {
    const roles = await this.rolesService.findAll();
    return roles.map((role) => serialize(role));
  }

  async overrideFor(userId: string) {
    const doc = await this.overrideModel.findOne({ userId: toObjectId(userId) }).lean();
    return doc ? serialize(doc) : null;
  }

  async listOverrides() {
    const docs = await this.overrideModel.find().sort({ updatedAt: -1 }).lean();
    return docs.map((doc) => serialize(doc));
  }

  /**
   * Single resolution rule: inherited role matrix, plus explicit grants, minus
   * explicit revocations. SUPER_ADMIN is never lockable.
   */
  async resolve(userId: string, role: UserRole): Promise<EffectivePermissions> {
    const inherited = await this.rolesService.permissionsFor(role);
    if (role === 'SUPER_ADMIN') {
      return { permissions: inherited, inherited, granted: [], revoked: [] };
    }

    const override = Types.ObjectId.isValid(userId)
      ? await this.overrideModel.findOne({ userId: new Types.ObjectId(userId) }).lean()
      : null;

    const validSet = new Set<string>(PERMISSIONS);
    const granted = ((override?.granted ?? []) as string[]).filter((permission) =>
      validSet.has(permission),
    ) as Permission[];
    const revoked = ((override?.revoked ?? []) as string[]).filter((permission) =>
      validSet.has(permission),
    ) as Permission[];
    const revokedSet = new Set(revoked);

    const permissions = Array.from(new Set<Permission>([...inherited, ...granted])).filter(
      (permission) => !revokedSet.has(permission),
    );

    return { permissions, inherited, granted, revoked };
  }

  async setOverride(
    userId: string,
    granted: string[] = [],
    revoked: string[] = [],
    actorId: string,
  ) {
    const userObjectId = toObjectId(userId, 'Utilisateur');
    const revokedSet = new Set(revoked);
    const grants = [...new Set(granted)].filter((permission) => !revokedSet.has(permission));

    const doc = await this.overrideModel.findOneAndUpdate(
      { userId: userObjectId },
      {
        $set: {
          granted: grants,
          revoked: [...new Set(revoked)],
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    return serialize(doc);
  }

  async clearOverride(userId: string): Promise<void> {
    const result = await this.overrideModel.deleteOne({ userId: toObjectId(userId) });
    if (result.deletedCount === 0) {
      throw BusinessException.notFound('Dérogation de permissions');
    }
  }

  async rolesWith(permission: string): Promise<UserRole[]> {
    if (!PERMISSIONS.includes(permission as Permission)) {
      throw BusinessException.business('Permission inconnue.');
    }
    const roles = await this.rolesService.findAll();
    const allowed: UserRole[] = [];
    for (const role of roles) {
      if (role.code === 'SUPER_ADMIN') {
        allowed.push('SUPER_ADMIN');
        continue;
      }
      if ((role.permissions as string[]).includes(permission)) {
        allowed.push(role.code as UserRole);
      }
    }
    return allowed;
  }
}
