import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { USER_ROLES, type UserRole } from '../../../common/constants/permissions.js';

export const USER_MODEL = 'User';

export const USER_STATUSES = ['active', 'inactive', 'suspended'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export interface User {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  avatar?: string;
  department?: string;
  jobTitle?: string;
  address?: string;
  assignedProjects: Types.ObjectId[];
  clientId?: Types.ObjectId;
  employeeId?: Types.ObjectId;
  emailVerified: boolean;
  emailVerifiedAt?: Date;
  mustChangePassword: boolean;
  passwordChangedAt?: Date;
  lastLogin?: Date;
  failedLoginAttempts: number;
  lockedUntil?: Date;
  tokenVersion: number;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<User>;

export const UserSchema = new Schema<User>(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, required: true, default: 'CLIENT' },
    status: { type: String, enum: USER_STATUSES, required: true, default: 'active' },
    avatar: { type: String, trim: true },
    department: { type: String, trim: true, maxlength: 120 },
    jobTitle: { type: String, trim: true, maxlength: 120 },
    address: { type: String, trim: true, maxlength: 300 },
    assignedProjects: [{ type: Schema.Types.ObjectId, ref: 'Project' }],
    clientId: { type: Schema.Types.ObjectId, ref: 'Client' },
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee' },
    emailVerified: { type: Boolean, default: false },
    emailVerifiedAt: { type: Date },
    mustChangePassword: { type: Boolean, default: false },
    passwordChangedAt: { type: Date },
    lastLogin: { type: Date },
    failedLoginAttempts: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date },
    tokenVersion: { type: Number, default: 0, min: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'users', versionKey: false },
);

UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ role: 1, status: 1 });
UserSchema.index({ deletedAt: 1 });
UserSchema.index({ clientId: 1 });
