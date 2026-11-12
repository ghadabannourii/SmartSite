import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types, type Connection, type Model, type QueryFilter } from 'mongoose';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { USER_ROLES, type Permission, type UserRole } from '../../common/constants/permissions.js';
import { BusinessException, ERROR_CODES } from '../../common/exceptions/business.exception.js';
import { paginate, type PaginatedResponse } from '../../common/dto/pagination.dto.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { normalizeEmail, objectIdArray } from '../../common/utils/mongo.util.js';
import { validatePasswordPolicy } from '../../common/utils/password-policy.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { PasswordService } from '../../common/security/password.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import { MailService } from '../mail/mail.service.js';
import { USER_MODEL, type User, type UserDocument } from './schemas/user.schema.js';
import type {
  CreateUserDto,
  ListUsersQueryDto,
  UpdateUserDto,
} from './dto/users.dto.js';

export interface PublicUser {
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

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(USER_MODEL) private readonly userModel: Model<User>,
    @InjectConnection() private readonly connection: Connection,
    private readonly passwords: PasswordService,
    private readonly permissionsService: PermissionsService,
    private readonly mail: MailService,
  ) {}

  async findByEmail(email: string, withPassword = false): Promise<UserDocument | null> {
    const query = this.userModel.findOne({
      email: normalizeEmail(email),
      deletedAt: null,
    });
    if (withPassword) query.select('+passwordHash');
    return query;
  }

  async findById(id: string, withPassword = false): Promise<UserDocument | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const query = this.userModel.findOne({ _id: id, deletedAt: null });
    if (withPassword) query.select('+passwordHash');
    return query;
  }

  async findByIdOrFail(id: string, withPassword = false): Promise<UserDocument> {
    const user = await this.findById(id, withPassword);
    if (!user) throw BusinessException.notFound('Utilisateur');
    return user;
  }

  async countSuperAdmins(): Promise<number> {
    return this.userModel.countDocuments({
      role: 'SUPER_ADMIN',
      status: 'active',
      deletedAt: null,
    });
  }

  async list(query: ListUsersQueryDto): Promise<PaginatedResponse<PublicUser>> {
    const filter: QueryFilter<User> = { deletedAt: null };
    if (query.role) filter.role = query.role;
    if (query.status) filter.status = query.status;
    if (query.department) filter.department = query.department;
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ firstName: regex }, { lastName: regex }, { email: regex }];
    }

    const page = await paginate(this.userModel, filter, query, {
      sort: { createdAt: -1 },
      allowedSortFields: ['createdAt', 'lastName', 'email', 'lastLogin'],
    });

    const cache = new Map<string, Permission[]>();
    const data: PublicUser[] = [];
    for (const item of page.data as Array<Record<string, unknown>>) {
      const key = String(item.id);
      if (!cache.has(key)) {
        cache.set(
          key,
          await this.permissionsService
            .resolve(key, item.role as UserRole)
            .then((result) => result.permissions),
        );
      }
      data.push(this.toPublic(item, cache.get(key) ?? []));
    }
    return { data, meta: page.meta };
  }

  async stats() {
    const [total, active, inactive, suspended, byRole, superAdmins] = await Promise.all([
      this.userModel.countDocuments({ deletedAt: null }),
      this.userModel.countDocuments({ deletedAt: null, status: 'active' }),
      this.userModel.countDocuments({ deletedAt: null, status: 'inactive' }),
      this.userModel.countDocuments({ deletedAt: null, status: 'suspended' }),
      this.userModel.aggregate<{ _id: string; count: number }>([
        { $match: { deletedAt: null } },
        { $group: { _id: '$role', count: { $sum: 1 } } },
      ]),
      this.countSuperAdmins(),
    ]);
    return {
      total,
      active,
      inactive,
      suspended,
      superAdmins,
      byRole: Object.fromEntries(byRole.map((row) => [row._id, row.count])),
    };
  }

  async createByAdmin(dto: CreateUserDto, actor: AuthenticatedUser): Promise<PublicUser> {
    if (!USER_ROLES.includes(dto.role as UserRole)) {
      throw BusinessException.business('Rôle invalide.');
    }
    if (dto.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      throw BusinessException.forbidden(
        'Seul un Super Administrateur peut créer un compte Super Administrateur.',
      );
    }

    const email = normalizeEmail(dto.email);
    const existing = await this.userModel.findOne({ email });
    if (existing) throw BusinessException.conflict('Un utilisateur avec cet email existe déjà.');

    const errors = validatePasswordPolicy(dto.password, { email });
    if (errors.length > 0) {
      throw new BusinessException(ERROR_CODES.VALIDATION_ERROR, errors[0]!, 400, errors);
    }

    const user = await this.userModel.create({
      firstName: dto.firstName.trim(),
      lastName: dto.lastName.trim(),
      email,
      phone: dto.phone.trim(),
      passwordHash: await this.passwords.hash(dto.password),
      role: dto.role,
      status: dto.status ?? 'active',
      department: dto.department,
      jobTitle: dto.jobTitle,
      address: dto.address,
      avatar: dto.avatar,
      assignedProjects: objectIdArray(dto.assignedProjects),
      clientId: dto.clientId ? new Types.ObjectId(dto.clientId) : undefined,
      employeeId: dto.employeeId ? new Types.ObjectId(dto.employeeId) : undefined,
      emailVerified: false,
      mustChangePassword: true,
      createdBy: new Types.ObjectId(actor.id),
    });

    void this.mail
      .send('account-created', email, {
        firstName: user.firstName,
        email,
        role: user.role,
      })
      .catch((error: unknown) =>
        this.logger.error(
          'Admin account email failed',
          error instanceof Error ? error.message : String(error),
        ),
      );

    return this.decorate(user.toObject(), await this.effectivePermissions(user));
  }

  /** Public sign-up path: always CLIENT, never an internal role. */
  async createRegistered(input: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<UserDocument> {
    const email = normalizeEmail(input.email);
    const errors = validatePasswordPolicy(input.password, { email });
    if (errors.length > 0) {
      throw new BusinessException(ERROR_CODES.VALIDATION_ERROR, errors[0]!, 400, errors);
    }

    const existing = await this.userModel.findOne({ email });
    if (existing) throw BusinessException.conflict('Un utilisateur avec cet email existe déjà.');

    return this.userModel.create({
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email,
      phone: input.phone.trim(),
      passwordHash: await this.passwords.hash(input.password),
      role: 'CLIENT',
      status: 'active',
      emailVerified: false,
      mustChangePassword: false,
    });
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    actor: AuthenticatedUser,
  ): Promise<PublicUser> {
    const target = await this.findByIdOrFail(id);

    if (target.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      throw BusinessException.forbidden(
        'Seul un Super Administrateur peut modifier un compte Super Administrateur.',
      );
    }
    if (dto.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      throw BusinessException.forbidden(
        'Seul un Super Administrateur peut attribuer ce rôle.',
      );
    }
    if (target.id === actor.id && dto.role && dto.role !== target.role) {
      throw BusinessException.business('Vous ne pouvez pas modifier votre propre rôle.');
    }
    if (target.id === actor.id && dto.status && dto.status !== 'active') {
      throw BusinessException.business('Vous ne pouvez pas désactiver votre propre compte.');
    }

    const demotingSuperAdmin =
      target.role === 'SUPER_ADMIN' &&
      ((dto.role !== undefined && dto.role !== 'SUPER_ADMIN') ||
        (dto.status !== undefined && dto.status !== 'active'));
    if (demotingSuperAdmin && (await this.countSuperAdmins()) <= 1) {
      throw BusinessException.business(
        'Le dernier Super Administrateur actif ne peut pas être rétrogradé ou désactivé.',
      );
    }

    const $set: Record<string, unknown> = { updatedBy: new Types.ObjectId(actor.id) };
    for (const field of [
      'firstName',
      'lastName',
      'phone',
      'role',
      'status',
      'department',
      'jobTitle',
      'address',
      'avatar',
    ] as const) {
      if (dto[field] !== undefined) $set[field] = dto[field];
    }
    if (dto.assignedProjects !== undefined) {
      $set.assignedProjects = objectIdArray(dto.assignedProjects);
    }
    if (dto.clientId !== undefined) {
      $set.clientId = dto.clientId ? new Types.ObjectId(dto.clientId) : null;
    }
    if (dto.employeeId !== undefined) {
      $set.employeeId = dto.employeeId ? new Types.ObjectId(dto.employeeId) : null;
    }
    if (dto.email !== undefined) {
      const email = normalizeEmail(dto.email);
      if (email !== target.email) {
        const conflict = await this.userModel.findOne({ email, _id: { $ne: target._id } });
        if (conflict) throw BusinessException.conflict('Un utilisateur avec cet email existe déjà.');
        $set.email = email;
        $set.emailVerified = false;
        $set.emailVerifiedAt = null;
      }
    }

    const updated = await this.userModel.findByIdAndUpdate(target._id, { $set }, { new: true });
    if (!updated) throw BusinessException.notFound('Utilisateur');
    return this.decorate(updated.toObject(), await this.effectivePermissions(updated));
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<{ deleted: true }> {
    const target = await this.findByIdOrFail(id);
    if (target.id === actor.id) {
      throw BusinessException.business('Vous ne pouvez pas supprimer votre propre compte.');
    }
    if (target.role === 'SUPER_ADMIN') {
      if (actor.role !== 'SUPER_ADMIN') {
        throw BusinessException.forbidden(
          'Seul un Super Administrateur peut supprimer un compte Super Administrateur.',
        );
      }
      if ((await this.countSuperAdmins()) <= 1) {
        throw BusinessException.business(
          'Le dernier Super Administrateur actif ne peut pas être supprimé.',
        );
      }
    }

    await this.userModel.updateOne(
      { _id: target._id },
      {
        $set: {
          deletedAt: new Date(),
          status: 'inactive',
          updatedBy: new Types.ObjectId(actor.id),
        },
      },
    );
    // Immediately invalidate every session of the removed account.
    await this.connection.collection('refresh_tokens').updateMany(
      { userId: target._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'user_deleted' } },
    );
    return { deleted: true };
  }

  async toggleStatus(id: string, actor: AuthenticatedUser): Promise<PublicUser> {
    const target = await this.findByIdOrFail(id);
    if (target.id === actor.id) {
      throw BusinessException.business('Vous ne pouvez pas modifier le statut de votre propre compte.');
    }
    if (target.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      throw BusinessException.forbidden(
        'Seul un Super Administrateur peut modifier un compte Super Administrateur.',
      );
    }
    if (target.status === 'active' && target.role === 'SUPER_ADMIN') {
      if ((await this.countSuperAdmins()) <= 1) {
        throw BusinessException.business(
          'Le dernier Super Administrateur actif ne peut pas être désactivé.',
        );
      }
    }
    const status = target.status === 'active' ? 'inactive' : 'active';
    return this.update(id, { status }, actor);
  }

  async markLogin(userId: string): Promise<void> {
    await this.userModel.updateOne(
      { _id: new Types.ObjectId(userId) },
      {
        $set: {
          lastLogin: new Date(),
          emailVerified: true,
          emailVerifiedAt: new Date(),
        },
      },
    );
  }

  async setPassword(
    userId: string,
    passwordHash: string,
    options: { revokeAllSessions?: boolean; keepSessionId?: string } = {},
  ): Promise<void> {
    await this.userModel.updateOne(
      { _id: new Types.ObjectId(userId) },
      {
        $set: { passwordHash, passwordChangedAt: new Date(), mustChangePassword: false },
        $inc: { tokenVersion: 1 },
      },
    );

    if (options.revokeAllSessions && options.keepSessionId) {
      await this.connection.collection('refresh_tokens').updateMany(
        { userId: new Types.ObjectId(userId), sessionId: { $ne: options.keepSessionId }, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'password_changed' } },
      );
    } else if (options.revokeAllSessions) {
      await this.connection.collection('refresh_tokens').updateMany(
        { userId: new Types.ObjectId(userId), revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'password_changed' } },
      );
    }
  }

  async effectivePermissions(user: Pick<User, 'role'> & { _id?: Types.ObjectId; id?: string }) {
    const id = (user as { id?: string }).id ?? (user as { _id?: Types.ObjectId })._id?.toString() ?? '';
    return this.permissionsService.resolve(id, user.role);
  }

  async profile(userId: string): Promise<PublicUser> {
    const user = await this.findByIdOrFail(userId);
    return this.decorate(user.toObject(), await this.effectivePermissions(user));
  }

  async effectiveForUser(userId: string) {
    const user = await this.findByIdOrFail(userId);
    return this.permissionsService.resolve(userId, user.role);
  }

  /** CLI-only path used by `npm run bootstrap:admin`. */
  async bootstrapSuperAdmin(input: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone: string;
  }): Promise<PublicUser> {
    const email = normalizeEmail(input.email);
    const existing = await this.userModel.findOne({ email }).select('+passwordHash');
    if (existing) {
      if (existing.role !== 'SUPER_ADMIN') {
        throw BusinessException.conflict(
          'This email already belongs to a non-SUPER_ADMIN account.',
        );
      }
      return this.decorate(existing.toObject(), await this.effectivePermissions(existing));
    }

    const errors = validatePasswordPolicy(input.password, { email });
    if (errors.length > 0) {
      throw new BusinessException(ERROR_CODES.VALIDATION_ERROR, errors[0]!, 400, errors);
    }

    const created = await this.userModel.create({
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email,
      phone: input.phone.trim(),
      passwordHash: await this.passwords.hash(input.password),
      role: 'SUPER_ADMIN',
      status: 'active',
      emailVerified: true,
      emailVerifiedAt: new Date(),
      mustChangePassword: false,
      passwordChangedAt: new Date(),
    });

    return this.decorate(created.toObject(), await this.effectivePermissions(created));
  }

  private decorate(
    user: unknown,
    effective: { permissions: Permission[] },
  ): PublicUser {
    const plain = serialize<Record<string, unknown>>(user);
    return {
      ...(plain as unknown as PublicUser),
      assignedProjects: (plain.assignedProjects as string[] | undefined) ?? [],
      permissions: effective.permissions,
    };
  }

  toPublic(
    user: unknown,
    permissions: Permission[],
  ): PublicUser {
    return this.decorate(user, { permissions });
  }
}
