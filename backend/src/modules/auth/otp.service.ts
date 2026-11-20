import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { BusinessException, ERROR_CODES } from '../../common/exceptions/business.exception.js';
import { generateNumericCode, hashOtp, verifyOtpHash } from '../../common/utils/crypto.util.js';
import {
  OTP_CHALLENGE_MODEL,
  type OtpChallenge,
  type OtpChallengeDocument,
  type OtpPurpose,
} from './schemas/otp-challenge.schema.js';

export interface CreatedOtp {
  challenge: OtpChallengeDocument;
  code: string;
}

export interface CreatedOtpResend extends CreatedOtp {}

@Injectable()
export class OtpService {
  constructor(
    private readonly config: ConfigService,
    @InjectModel(OTP_CHALLENGE_MODEL)
    private readonly otpModel: Model<OtpChallenge>,
  ) {}

  private get secret(): string {
    return this.config.getOrThrow<string>('otp.hashSecret');
  }

  private get ttlSeconds(): number {
    return this.config.get<number>('otp.ttlSeconds') ?? 300;
  }

  private get length(): number {
    return this.config.get<number>('otp.length') ?? 6;
  }

  private get maxAttempts(): number {
    return this.config.get<number>('otp.maxAttempts') ?? 5;
  }

  private get resendCooldown(): number {
    return this.config.get<number>('otp.resendCooldownSeconds') ?? 60;
  }

  private get maxResendsLimit(): number {
    return this.config.get<number>('otp.maxResends') ?? 3;
  }

  async create(
    userId: string,
    purpose: OtpPurpose,
    context: { ip?: string; userAgent?: string } = {},
  ): Promise<CreatedOtp> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BusinessException(ERROR_CODES.VALIDATION_ERROR, 'Utilisateur invalide.', 400);
    }

    // Only one active challenge per purpose: requesting a new code invalidates
    // the previous one so an old code can never be replayed.
    await this.otpModel.updateMany(
      {
        userId: new Types.ObjectId(userId),
        purpose,
        consumedAt: { $exists: false },
      },
      { $set: { consumedAt: new Date() } },
    );

    const code = generateNumericCode(this.length);
    const challenge = await this.otpModel.create({
      userId: new Types.ObjectId(userId),
      purpose,
      codeHash: hashOtp(code, this.secret),
      attempts: 0,
      resends: 0,
      maxAttempts: this.maxAttempts,
      lastSentAt: new Date(),
      expiresAt: new Date(Date.now() + this.ttlSeconds * 1000),
      ip: context.ip,
      userAgent: context.userAgent?.slice(0, 500),
    });

    return { challenge, code };
  }

  async findById(challengeId: string): Promise<OtpChallengeDocument | null> {
    if (!Types.ObjectId.isValid(challengeId)) return null;
    return this.otpModel.findById(challengeId);
  }

  /**
   * Verifies a code with a single atomic attempt counter. Returns the consumed
   * challenge on success.
   */
  async verify(
    challengeId: string,
    code: string,
    expectedPurpose?: OtpPurpose,
  ): Promise<OtpChallengeDocument> {
    const challenge = await this.findById(challengeId);
    if (!challenge) {
      throw new BusinessException(ERROR_CODES.OTP_INVALID, 'Code de vérification invalide.', 400);
    }
    if (expectedPurpose && challenge.purpose !== expectedPurpose) {
      throw new BusinessException(ERROR_CODES.OTP_INVALID, 'Code de vérification invalide.', 400);
    }
    if (challenge.consumedAt) {
      throw new BusinessException(
        ERROR_CODES.OTP_INVALID,
        'Ce code a déjà été utilisé.',
        400,
      );
    }
    if (challenge.expiresAt.getTime() <= Date.now()) {
      throw new BusinessException(
        ERROR_CODES.OTP_EXPIRED,
        'Ce code a expiré. Demandez un nouveau code.',
        410,
      );
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      throw new BusinessException(
        ERROR_CODES.OTP_TOO_MANY_ATTEMPTS,
        'Trop de tentatives. Demandez un nouveau code.',
        429,
      );
    }

    // The attempt limit is part of the atomic filter: two concurrent requests
    // can no longer both increment past `maxAttempts`.
    const counted = await this.otpModel.findOneAndUpdate(
      {
        _id: challenge._id,
        consumedAt: { $exists: false },
        attempts: { $lt: challenge.maxAttempts },
      },
      { $inc: { attempts: 1 } },
      { new: true },
    );
    if (!counted) {
      // Distinguish an exhausted counter from a concurrent consumption so the
      // caller gets an actionable error without weakening either guard.
      const latest = await this.findById(challengeId);
      if (latest?.consumedAt) {
        throw new BusinessException(ERROR_CODES.OTP_INVALID, 'Ce code a déjà été utilisé.', 400);
      }
      throw new BusinessException(
        ERROR_CODES.OTP_TOO_MANY_ATTEMPTS,
        'Trop de tentatives. Demandez un nouveau code.',
        429,
      );
    }

    if (!verifyOtpHash(code, counted.codeHash, this.secret)) {
      const remaining = Math.max(0, counted.maxAttempts - counted.attempts);
      throw new BusinessException(
        ERROR_CODES.OTP_INVALID,
        remaining > 0
          ? `Code invalide. ${remaining} tentative(s) restante(s).`
          : 'Trop de tentatives. Demandez un nouveau code.',
        400,
        { attemptsRemaining: remaining },
      );
    }

    const consumed = await this.otpModel.findOneAndUpdate(
      { _id: counted._id, consumedAt: { $exists: false } },
      { $set: { consumedAt: new Date() } },
      { new: true },
    );
    if (!consumed) {
      throw new BusinessException(ERROR_CODES.OTP_INVALID, 'Ce code a déjà été utilisé.', 400);
    }
    return consumed;
  }

  async resend(
    challengeId: string,
    context: { ip?: string; userAgent?: string } = {},
  ): Promise<CreatedOtpResend> {
    const challenge = await this.findById(challengeId);
    if (!challenge || challenge.consumedAt) {
      throw new BusinessException(ERROR_CODES.OTP_INVALID, 'Demande de code invalide.', 400);
    }
    if (challenge.expiresAt.getTime() <= Date.now() && challenge.resends >= this.maxResendsLimit) {
      throw new BusinessException(
        ERROR_CODES.OTP_EXPIRED,
        'Ce code a expiré. Recommencez la procédure.',
        410,
      );
    }
    if (challenge.resends >= this.maxResendsLimit) {
      throw new BusinessException(
        ERROR_CODES.OTP_TOO_MANY_ATTEMPTS,
        'Nombre maximal de renvois atteint. Recommencez la procédure.',
        429,
      );
    }

    const waitMs = challenge.lastSentAt.getTime() + this.resendCooldown * 1000 - Date.now();
    if (waitMs > 0) {
      throw new BusinessException(
        ERROR_CODES.RATE_LIMITED,
        `Veuillez patienter ${Math.ceil(waitMs / 1000)} seconde(s) avant de demander un nouveau code.`,
        429,
        { retryAfterSeconds: Math.ceil(waitMs / 1000) },
      );
    }

    // Same race class as `verify()`: both the cooldown and the resend cap are
    // enforced atomically, not only from the stale document read above.
    const cutoff = new Date(Date.now() - this.resendCooldown * 1000);
    const code = generateNumericCode(this.length);
    const updated = await this.otpModel.findOneAndUpdate(
      {
        _id: challenge._id,
        consumedAt: { $exists: false },
        resends: { $lt: this.maxResendsLimit },
        lastSentAt: { $lte: cutoff },
      },
      {
        $set: {
          codeHash: hashOtp(code, this.secret),
          attempts: 0,
          lastSentAt: new Date(),
          expiresAt: new Date(Date.now() + this.ttlSeconds * 1000),
          ip: context.ip ?? challenge.ip,
          userAgent: context.userAgent?.slice(0, 500) ?? challenge.userAgent,
        },
        $inc: { resends: 1 },
      },
      { new: true },
    );
    if (!updated) {
      const latest = await this.findById(challengeId);
      if (!latest || latest.consumedAt) {
        throw new BusinessException(ERROR_CODES.OTP_INVALID, 'Demande de code invalide.', 400);
      }
      if (latest.resends >= this.maxResendsLimit) {
        throw new BusinessException(
          ERROR_CODES.OTP_TOO_MANY_ATTEMPTS,
          'Nombre maximal de renvois atteint. Recommencez la procédure.',
          429,
        );
      }
      const retryMs = latest.lastSentAt.getTime() + this.resendCooldown * 1000 - Date.now();
      throw new BusinessException(
        ERROR_CODES.RATE_LIMITED,
        `Veuillez patienter ${Math.max(1, Math.ceil(retryMs / 1000))} seconde(s) avant de demander un nouveau code.`,
        429,
        { retryAfterSeconds: Math.max(1, Math.ceil(retryMs / 1000)) },
      );
    }
    return { challenge: updated, code };
  }

  expiresInSeconds(): number {
    return this.ttlSeconds;
  }

  resendCooldownSeconds(): number {
    return this.resendCooldown;
  }

  maxResends(): number {
    return this.maxResendsLimit;
  }
}
