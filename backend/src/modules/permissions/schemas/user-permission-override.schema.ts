import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { PERMISSIONS } from '../../../common/constants/permissions.js';

export const USER_PERMISSION_OVERRIDE_MODEL = 'UserPermissionOverride';

export interface UserPermissionOverride {
  userId: Types.ObjectId;
  granted: string[];
  revoked: string[];
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type UserPermissionOverrideDocument = HydratedDocument<UserPermissionOverride>;

export const UserPermissionOverrideSchema = new Schema<UserPermissionOverride>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    granted: [{ type: String, enum: PERMISSIONS }],
    revoked: [{ type: String, enum: PERMISSIONS }],
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'user_permission_overrides', versionKey: false },
);
