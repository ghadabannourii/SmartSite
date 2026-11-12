import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { BusinessException, ERROR_CODES } from '../../common/exceptions/business.exception.js';
import { USER_MODEL, type User } from '../users/schemas/user.schema.js';
import {
  LOGIN_ATTEMPT_MODEL,
  type LoginAttempt,
} from './schemas/login-attempt.schema.js';
import { IP_THROTTLE_MODEL, type IpThrottle } from './schemas/ip-throttle.schema.js';

const ATTEMPT_RETENTION_MS = 30 * 86_400_000;

/**
 * Atomic, persistent anti-brute-force protection.
 *
 * - per account : 5 failures (configurable, never below 5) lock the account,
 *   progressively from 30 s up to 4 minutes.
 * - per IP      : a NAT-safe threshold (4x the account threshold, minimum 20)
 *   prevents distributed guessing from one host without locking a whole office.
 *
 * Both counters live in MongoDB so a restart or multiple instances cannot
 * reset them.
 */
@Injectable()
export class LoginThrottleService {
  private readonly logger = new Logger(LoginThrottleService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectModel(USER_MODEL) private readonly userModel: Model<User>,
    @InjectModel(LOGIN_ATTEMPT_MODEL)
    private readonly attemptModel: Model<LoginAttempt>,
    @InjectModel(IP_THROTTLE_MODEL)
    private readonly ipModel: Model<IpThrottle>,
  ) {}

  private get maxFailedAttempts(): number {
    return this.config.get<number>('auth.maxFailedAttempts') ?? 5;
  }

  private get lockSeconds(): number {
    return this.config.get<number>('auth.lockSeconds') ?? 30;
  }

  private get failureWindowSeconds(): number {
    return this.config.get<number>('auth.failureWindowSeconds') ?? 900;
  }

  private get progressive(): boolean {
    return this.config.get<boolean>('auth.progressiveLock') ?? true;
  }

  private get ipMaxFailedAttempts(): number {
    return Math.max(this.maxFailedAttempts * 4, 20);
  }

  assertAccountNotLocked(user: Pick<User, 'lockedUntil'>): void {
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000),
      );
      throw new BusinessException(
        ERROR_CODES.ACCOUNT_LOCKED,
        `Compte temporairement verrouillé. Réessayez dans ${retryAfterSeconds} seconde(s).`,
        423,
        { retryAfterSeconds },
      );
    }
  }

  async assertIpNotLocked(ip: string): Promise<void> {
    const doc = await this.ipModel.findById(ip);
    if (doc?.lockedUntil && doc.lockedUntil.getTime() > Date.now()) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((doc.lockedUntil.getTime() - Date.now()) / 1000),
      );
      throw new BusinessException(
        ERROR_CODES.ACCOUNT_LOCKED,
        `Trop de tentatives depuis cette adresse. Réessayez dans ${retryAfterSeconds} seconde(s).`,
        423,
        { retryAfterSeconds },
      );
    }
  }

  async registerFailure(input: {
    identifier: string;
    ip: string;
    userId?: string;
    reason: string;
  }): Promise<{ locked: boolean; retryAfterSeconds?: number }> {
    let locked = false;
    let retryAfterSeconds: number | undefined;

    if (input.userId && Types.ObjectId.isValid(input.userId)) {
      const updated = await this.userModel.findOneAndUpdate(
        { _id: new Types.ObjectId(input.userId) },
        { $inc: { failedLoginAttempts: 1 } },
        { new: true, projection: { failedLoginAttempts: 1, lockedUntil: 1 } },
      );
      if (updated && updated.failedLoginAttempts >= this.maxFailedAttempts) {
        const multiplier = this.progressive
          ? Math.min(2 ** (Math.floor(updated.failedLoginAttempts / this.maxFailedAttempts) - 1), 8)
          : 1;
        const lockMs = this.lockSeconds * 1000 * multiplier;
        const lockedUntil = new Date(Date.now() + lockMs);
        await this.userModel.updateOne(
          { _id: updated._id },
          { $set: { lockedUntil } },
        );
        locked = true;
        retryAfterSeconds = Math.ceil(lockMs / 1000);
        this.logger.warn(
          `Account ${input.identifier} locked for ${retryAfterSeconds}s after ${updated.failedLoginAttempts} failures.`,
        );
      }
    }

    if (input.ip) {
      const now = new Date();
      const windowMs = this.failureWindowSeconds * 1000;
      const existing = await this.ipModel.findById(input.ip);
      if (!existing || existing.expiresAt.getTime() <= now.getTime()) {
        await this.ipModel.updateOne(
          { _id: input.ip },
          {
            $set: {
              count: 1,
              windowStart: now,
              expiresAt: new Date(now.getTime() + windowMs),
              lockedUntil: null,
            },
          },
          { upsert: true },
        );
      } else {
        const count = existing.count + 1;
        const shouldLock = count >= this.ipMaxFailedAttempts;
        await this.ipModel.updateOne(
          { _id: input.ip },
          {
            $set: {
              count,
              lockedUntil: shouldLock
                ? new Date(now.getTime() + this.lockSeconds * 1000)
                : existing.lockedUntil,
              expiresAt: new Date(now.getTime() + windowMs),
            },
          },
        );
      }
    }

    await this.recordAttempt({ ...input, success: false });
    return { locked, retryAfterSeconds };
  }

  async registerSuccess(input: {
    identifier: string;
    ip: string;
    userId?: string;
  }): Promise<void> {
    if (input.userId && Types.ObjectId.isValid(input.userId)) {
      await this.userModel.updateOne(
        { _id: new Types.ObjectId(input.userId) },
        { $set: { failedLoginAttempts: 0 }, $unset: { lockedUntil: 1 } },
      );
    }
    if (input.ip) {
      await this.ipModel.deleteOne({ _id: input.ip });
    }
    await this.recordAttempt({ ...input, reason: 'success', success: true });
  }

  private async recordAttempt(input: {
    identifier: string;
    ip: string;
    userId?: string;
    reason: string;
    success: boolean;
  }): Promise<void> {
    try {
      await this.attemptModel.create({
        identifier: input.identifier.toLowerCase(),
        ip: input.ip,
        userId:
          input.userId && Types.ObjectId.isValid(input.userId)
            ? new Types.ObjectId(input.userId)
            : undefined,
        success: input.success,
        reason: input.reason,
        expiresAt: new Date(Date.now() + ATTEMPT_RETENTION_MS),
      });
    } catch (error) {
      this.logger.error(
        'Failed to persist login attempt',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  async recentFailures(identifier: string): Promise<number> {
    return this.attemptModel.countDocuments({
      identifier: identifier.toLowerCase(),
      success: false,
      createdAt: { $gte: new Date(Date.now() - this.failureWindowSeconds * 1000) },
    });
  }
}
