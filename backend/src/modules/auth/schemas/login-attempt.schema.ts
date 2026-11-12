import { Schema, type HydratedDocument, type Types } from 'mongoose';

export const LOGIN_ATTEMPT_MODEL = 'LoginAttempt';

export interface LoginAttempt {
  identifier: string;
  ip: string;
  userId?: Types.ObjectId;
  success: boolean;
  reason: string;
  expiresAt: Date;
  createdAt: Date;
}

export type LoginAttemptDocument = HydratedDocument<LoginAttempt>;

export const LoginAttemptSchema = new Schema<LoginAttempt>(
  {
    identifier: { type: String, required: true, lowercase: true, trim: true },
    ip: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    success: { type: Boolean, required: true },
    reason: { type: String, required: true, maxlength: 120 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'login_attempts', versionKey: false },
);

LoginAttemptSchema.index({ identifier: 1, createdAt: -1 });
LoginAttemptSchema.index({ ip: 1, createdAt: -1 });
LoginAttemptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
