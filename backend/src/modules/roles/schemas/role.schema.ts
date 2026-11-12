import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { PERMISSIONS, USER_ROLES, type UserRole } from '../../../common/constants/permissions.js';

export const ROLE_MODEL = 'Role';

export interface Role {
  code: UserRole;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type RoleDocument = HydratedDocument<Role>;

export const RoleSchema = new Schema<Role>(
  {
    code: { type: String, enum: USER_ROLES, required: true, unique: true },
    name: { type: String, required: true, maxlength: 120 },
    description: { type: String, maxlength: 300 },
    isSystem: { type: Boolean, default: true },
    permissions: [{ type: String, enum: PERMISSIONS }],
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'roles', versionKey: false },
);
