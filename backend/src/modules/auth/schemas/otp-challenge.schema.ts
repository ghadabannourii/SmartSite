import { Schema, type HydratedDocument, type Types } from 'mongoose';

export const OTP_CHALLENGE_MODEL = 'OtpChallenge';

export const OTP_PURPOSES = ['login', 'email_verification', 'password_reset'] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

export interface OtpChallenge {
  userId: Types.ObjectId;
  purpose: OtpPurpose;
  codeHash: string;
  attempts: number;
  resends: number;
  maxAttempts: number;
  lastSentAt: Date;
  expiresAt: Date;
  consumedAt?: Date;
  ip?: string;
  userAgent?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type OtpChallengeDocument = HydratedDocument<OtpChallenge>;

export const OtpChallengeSchema = new Schema<OtpChallenge>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    purpose: { type: String, enum: OTP_PURPOSES, required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0, min: 0 },
    resends: { type: Number, default: 0, min: 0 },
    maxAttempts: { type: Number, required: true },
    lastSentAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date },
    ip: { type: String, maxlength: 80 },
    userAgent: { type: String, maxlength: 500 },
  },
  { timestamps: true, collection: 'otp_challenges', versionKey: false },
);

OtpChallengeSchema.index({ userId: 1, purpose: 1, consumedAt: 1 });
OtpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
