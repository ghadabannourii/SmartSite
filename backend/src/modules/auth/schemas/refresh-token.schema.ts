import { Schema, type HydratedDocument, type Types } from 'mongoose';

export const REFRESH_TOKEN_MODEL = 'RefreshToken';

export interface RefreshToken {
  userId: Types.ObjectId;
  jti: string;
  tokenHash: string;
  familyId: string;
  sessionId: string;
  userAgent?: string;
  ip?: string;
  expiresAt: Date;
  revokedAt?: Date;
  revokedReason?: string;
  replacedByJti?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type RefreshTokenDocument = HydratedDocument<RefreshToken>;

export const RefreshTokenSchema = new Schema<RefreshToken>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    jti: { type: String, required: true, unique: true },
    tokenHash: { type: String, required: true, unique: true },
    familyId: { type: String, required: true, index: true },
    sessionId: { type: String, required: true, index: true },
    userAgent: { type: String, maxlength: 500 },
    ip: { type: String, maxlength: 80 },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    revokedReason: { type: String, maxlength: 120 },
    replacedByJti: { type: String },
  },
  { timestamps: true, collection: 'refresh_tokens', versionKey: false },
);

RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
RefreshTokenSchema.index({ userId: 1, sessionId: 1, revokedAt: 1 });
