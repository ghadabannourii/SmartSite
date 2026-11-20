import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Types, type Model } from 'mongoose';
import { BusinessException, ERROR_CODES } from '../../common/exceptions/business.exception.js';
import type { UserRole } from '../../common/constants/permissions.js';
import { randomToken, sha256 } from '../../common/utils/crypto.util.js';
import { durationToMs } from '../../common/utils/time.util.js';
import {
  REFRESH_TOKEN_MODEL,
  type RefreshToken,
} from './schemas/refresh-token.schema.js';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  familyId: string;
  userId: string;
  accessExpiresIn: number;
  refreshExpiresIn: number;
}

export interface RotatedTokens extends IssuedTokens {}

export interface SessionSummary {
  sessionId: string;
  ip?: string;
  userAgent?: string;
  createdAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
  revoked: boolean;
}

@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectModel(REFRESH_TOKEN_MODEL)
    private readonly refreshModel: Model<RefreshToken>,
  ) {}

  private get accessTtlSeconds(): number {
    return Math.max(
      60,
      Math.floor(
        durationToMs(this.config.get<string>('jwt.accessExpiresIn') ?? '10m', 600_000) / 1000,
      ),
    );
  }

  private get refreshTtlMs(): number {
    return Math.max(
      60_000,
      durationToMs(this.config.get<string>('jwt.refreshExpiresIn') ?? '7d', 604_800_000),
    );
  }

  get accessExpiresIn(): number {
    return this.accessTtlSeconds;
  }

  get refreshExpiresIn(): number {
    return Math.floor(this.refreshTtlMs / 1000);
  }

  private async signAccessToken(
    userId: string,
    role: UserRole,
    sessionId: string,
  ): Promise<string> {
    return this.jwt.signAsync(
      {
        sub: userId,
        jti: randomUUID(),
        sid: sessionId,
        role,
        type: 'access',
      },
      {
        secret: this.config.getOrThrow<string>('jwt.accessSecret'),
        expiresIn: this.accessTtlSeconds,
        issuer: this.config.get<string>('jwt.issuer'),
        audience: this.config.get<string>('jwt.audience'),
        algorithm: 'HS256',
      },
    );
  }

  private async persistRefreshToken(
    userId: string,
    sessionId: string,
    familyId: string,
    ip?: string,
    userAgent?: string,
  ): Promise<{ raw: string; jti: string }> {
    const raw = randomToken(48);
    const jti = randomUUID();
    await this.refreshModel.create({
      userId: new Types.ObjectId(userId),
      jti,
      tokenHash: sha256(raw),
      familyId,
      sessionId,
      ip,
      userAgent: userAgent?.slice(0, 500),
      expiresAt: new Date(Date.now() + this.refreshTtlMs),
    });
    return { raw, jti };
  }

  async createSession(
    userId: string,
    role: UserRole,
    ip?: string,
    userAgent?: string,
  ): Promise<IssuedTokens> {
    const sessionId = randomUUID();
    const familyId = randomUUID();
    const { raw } = await this.persistRefreshToken(userId, sessionId, familyId, ip, userAgent);
    return {
      accessToken: await this.signAccessToken(userId, role, sessionId),
      refreshToken: raw,
      sessionId,
      familyId,
      userId,
      accessExpiresIn: this.accessExpiresIn,
      refreshExpiresIn: this.refreshExpiresIn,
    };
  }

  /**
   * Refresh-token rotation with reuse detection. Presenting an already-rotated
   * token is treated as theft: the whole session family is revoked.
   */
  async rotate(
    rawToken: string,
    ip?: string,
    userAgent?: string,
  ): Promise<RotatedTokens & { role: UserRole }> {
    const tokenHash = sha256(rawToken);
    const current = await this.refreshModel.findOne({ tokenHash });
    if (!current) {
      throw new BusinessException(
        ERROR_CODES.TOKEN_INVALID,
        'Jeton de rafraîchissement invalide.',
        401,
      );
    }

    if (current.revokedAt) {
      if (current.replacedByJti) {
        await this.revokeFamily(current.familyId, 'reuse_detected');
        this.logger.warn(`Refresh token reuse detected for family ${current.familyId}.`);
        throw new BusinessException(
          ERROR_CODES.TOKEN_REUSED,
          'Jeton déjà utilisé. Toutes les sessions de cette famille ont été révoquées.',
          401,
        );
      }
      throw new BusinessException(
        ERROR_CODES.TOKEN_INVALID,
        'Jeton de rafraîchissement révoqué.',
        401,
      );
    }

    if (current.expiresAt.getTime() <= Date.now()) {
      await this.refreshModel.updateOne(
        { _id: current._id, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'expired' } },
      );
      throw new BusinessException(
        ERROR_CODES.TOKEN_INVALID,
        'Jeton de rafraîchissement expiré.',
        401,
      );
    }

    // Validate the account BEFORE rotating: a disabled or deleted user must
    // never be left with a freshly issued refresh token. Revoking the whole
    // family is stronger than the old post-hoc single-session revoke.
    const user = await this.findRotatingUser(current.userId);
    if (!user || user.status !== 'active' || user.deletedAt) {
      await this.revokeFamily(current.familyId, 'user_inactive');
      throw new BusinessException(ERROR_CODES.TOKEN_INVALID, 'Session invalide.', 401);
    }

    const claimed = await this.refreshModel.findOneAndUpdate(
      { _id: current._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'rotated' } },
      { new: false },
    );
    if (!claimed) {
      await this.revokeFamily(current.familyId, 'reuse_detected');
      throw new BusinessException(
        ERROR_CODES.TOKEN_REUSED,
        'Jeton déjà utilisé. Toutes les sessions de cette famille ont été révoquées.',
        401,
      );
    }

    const { raw, jti } = await this.persistRefreshToken(
      current.userId.toString(),
      current.sessionId,
      current.familyId,
      ip ?? current.ip,
      userAgent ?? current.userAgent,
    );
    await this.refreshModel.updateOne(
      { _id: current._id },
      { $set: { replacedByJti: jti } },
    );

    return {
      accessToken: await this.signAccessToken(
        current.userId.toString(),
        user.role,
        current.sessionId,
      ),
      refreshToken: raw,
      sessionId: current.sessionId,
      familyId: current.familyId,
      userId: current.userId.toString(),
      accessExpiresIn: this.accessExpiresIn,
      refreshExpiresIn: this.refreshExpiresIn,
      role: user.role,
    };
  }

  /** Live account state used to refuse rotation for inactive users. */
  private async findRotatingUser(
    userId: Types.ObjectId,
  ): Promise<{ role: UserRole; status?: string; deletedAt?: Date } | null> {
    const doc = await this.refreshModel.db
      .collection('users')
      .findOne({ _id: userId }, { projection: { role: 1, status: 1, deletedAt: 1 } });
    if (!doc) return null;
    return {
      role: (doc.role as UserRole) ?? 'CLIENT',
      status: doc.status as string | undefined,
      deletedAt: (doc.deletedAt as Date | undefined) ?? undefined,
    };
  }

  async isSessionActive(userId: string, sessionId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(userId) || !sessionId) return false;
    const count = await this.refreshModel.countDocuments({
      userId: new Types.ObjectId(userId),
      sessionId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });
    return count > 0;
  }

  async revokeSession(sessionId: string, reason = 'logout'): Promise<void> {
    await this.refreshModel.updateMany(
      { sessionId, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: reason } },
    );
  }

  async revokeFamily(familyId: string, reason: string): Promise<void> {
    await this.refreshModel.updateMany(
      { familyId, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: reason } },
    );
  }

  async revokeAllForUser(userId: string, reason = 'logout_all'): Promise<void> {
    if (!Types.ObjectId.isValid(userId)) return;
    await this.refreshModel.updateMany(
      { userId: new Types.ObjectId(userId), revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: reason } },
    );
  }

  async revokeOtherSessions(
    userId: string,
    sessionId: string,
    reason = 'password_changed',
  ): Promise<void> {
    if (!Types.ObjectId.isValid(userId)) return;
    await this.refreshModel.updateMany(
      { userId: new Types.ObjectId(userId), sessionId: { $ne: sessionId }, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: reason } },
    );
  }

  async listSessions(userId: string): Promise<SessionSummary[]> {
    if (!Types.ObjectId.isValid(userId)) return [];
    const docs = await this.refreshModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const sessions = new Map<string, SessionSummary>();
    for (const doc of docs) {
      const existing = sessions.get(doc.sessionId);
      if (!existing) {
        sessions.set(doc.sessionId, {
          sessionId: doc.sessionId,
          ip: doc.ip,
          userAgent: doc.userAgent,
          createdAt: doc.createdAt,
          lastUsedAt: doc.createdAt,
          expiresAt: doc.expiresAt,
          revoked: Boolean(doc.revokedAt),
        });
        continue;
      }
      if (doc.createdAt > existing.lastUsedAt) existing.lastUsedAt = doc.createdAt;
      if (!doc.revokedAt) existing.revoked = false;
      if (doc.expiresAt > existing.expiresAt) existing.expiresAt = doc.expiresAt;
    }
    return [...sessions.values()];
  }

  async history(userId: string, limit = 50) {
    if (!Types.ObjectId.isValid(userId)) return [];
    const docs = await this.refreshModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .limit(Math.min(limit, 100))
      .lean();
    return docs.map((doc) => ({
      id: doc._id.toString(),
      sessionId: doc.sessionId,
      familyId: doc.familyId,
      ip: doc.ip,
      userAgent: doc.userAgent,
      createdAt: doc.createdAt,
      expiresAt: doc.expiresAt,
      revokedAt: doc.revokedAt ?? null,
      revokedReason: doc.revokedReason ?? null,
      status: doc.revokedAt ? 'revoked' : doc.expiresAt <= new Date() ? 'expired' : 'active',
    }));
  }
}
