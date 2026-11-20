import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { BusinessException, ERROR_CODES } from '../../common/exceptions/business.exception.js';
import { randomToken, sha256 } from '../../common/utils/crypto.util.js';
import { durationToMs } from '../../common/utils/time.util.js';
import { normalizeEmail } from '../../common/utils/mongo.util.js';
import { maskEmail } from '../../common/utils/serialize.util.js';
import { validatePasswordPolicy } from '../../common/utils/password-policy.util.js';
import { PasswordService } from '../../common/security/password.service.js';
import { UsersService, type PublicUser } from '../users/users.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import { MailService } from '../mail/mail.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CAPTCHA_ACTIONS, CaptchaService } from './captcha.service.js';
import { LoginThrottleService } from './login-throttle.service.js';
import { OtpService } from './otp.service.js';
import { TokenService } from './token.service.js';
import {
  PASSWORD_RESET_TICKET_MODEL,
  type PasswordResetTicket,
} from './schemas/password-reset-ticket.schema.js';
import type {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResendOtpDto,
  ResetPasswordDto,
  VerifyLoginOtpDto,
  VerifyResetOtpDto,
} from './dto/auth.dto.js';

interface RequestContext {
  ip: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly permissions: PermissionsService,
    private readonly tokens: TokenService,
    private readonly otp: OtpService,
    private readonly captcha: CaptchaService,
    private readonly throttle: LoginThrottleService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    @InjectModel(PASSWORD_RESET_TICKET_MODEL)
    private readonly resetModel: Model<PasswordResetTicket>,
  ) {}

  async register(dto: RegisterDto, ctx: RequestContext) {
    await this.captcha.assertValid(dto.captchaToken, ctx.ip, CAPTCHA_ACTIONS.register);
    const email = normalizeEmail(dto.email);

    const existing = await this.users.findByEmail(email);
    if (existing) {
      // Constant-time decoy work + strictly identical response: no account
      // enumeration, including through the response shape or the message.
      await this.passwords.verifyDummy(dto.password);
      return this.registrationResponse(email);
    }

    let user;
    try {
      user = await this.users.createRegistered({
        firstName: dto.firstName,
        lastName: dto.lastName,
        email,
        phone: dto.phone,
        password: dto.password,
      });
    } catch (error) {
      if (error instanceof BusinessException && error.code === ERROR_CODES.CONFLICT) {
        return this.registrationResponse(email);
      }
      throw error;
    }

    const challenge = await this.otp.create(user.id, 'email_verification', ctx);
    await this.sendOtpMail('verify-email', user, challenge.code, ctx);

    void this.audit.record(
      {
        action: 'CREATE',
        module: 'Auth',
        resourceId: user.id,
        resourceType: 'User',
        description: `Inscription publique du compte ${email}`,
        severity: 'info',
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
      },
      { id: user.id, email },
    );

    return this.registrationResponse(email);
  }

  async login(dto: LoginDto, ctx: RequestContext) {
    await this.captcha.assertValid(dto.captchaToken, ctx.ip, CAPTCHA_ACTIONS.login);
    await this.throttle.assertIpNotLocked(ctx.ip);

    const identifier = normalizeEmail(dto.email);
    const user = await this.users.findByEmail(identifier, true);

    if (!user) {
      await this.passwords.verifyDummy(dto.password);
      await this.throttle.registerFailure({
        identifier,
        ip: ctx.ip,
        reason: 'unknown_account',
      });
      await this.audit.record(
        {
          action: 'LOGIN',
          module: 'Auth',
          description: `Échec de connexion (compte inconnu) pour ${identifier}`,
          severity: 'warning',
          ipAddress: ctx.ip,
          userAgent: ctx.userAgent,
        },
        { email: identifier },
      );
      throw this.invalidCredentials();
    }

    this.throttle.assertAccountNotLocked(user);

    if (user.status !== 'active' || user.deletedAt) {
      await this.throttle.registerFailure({
        identifier,
        ip: ctx.ip,
        userId: user.id,
        reason: 'account_inactive',
      });
      throw this.invalidCredentials();
    }

    const valid = await this.passwords.verify(user.passwordHash, dto.password);
    if (!valid) {
      await this.throttle.registerFailure({
        identifier,
        ip: ctx.ip,
        userId: user.id,
        reason: 'bad_password',
      });
      await this.audit.record(
        {
          action: 'LOGIN',
          module: 'Auth',
          resourceId: user.id,
          resourceType: 'User',
          description: `Échec de connexion (mot de passe invalide) pour ${identifier}`,
          severity: 'warning',
          ipAddress: ctx.ip,
          userAgent: ctx.userAgent,
        },
        { id: user.id, email: identifier },
      );
      throw this.invalidCredentials();
    }

    await this.throttle.registerSuccess({
      identifier,
      ip: ctx.ip,
      userId: user.id,
    });

    const challenge = await this.otp.create(user.id, 'login', ctx);
    await this.sendOtpMail('login-otp', user, challenge.code, ctx);

    return {
      otpRequired: true,
      challengeId: challenge.challenge.id,
      expiresIn: this.otp.expiresInSeconds(),
      resendCooldown: this.otp.resendCooldownSeconds(),
      email: maskEmail(user.email),
    };
  }

  async verifyLoginOtp(dto: VerifyLoginOtpDto, ctx: RequestContext) {
    const challenge = await this.otp.verify(dto.challengeId, dto.code, 'login');
    const user = await this.users.findById(challenge.userId.toString());
    if (!user || user.status !== 'active' || user.deletedAt) {
      throw this.invalidCredentials();
    }

    const wasVerified = user.emailVerified;
    await this.users.markLogin(user.id);
    await this.throttle.registerSuccess({
      identifier: user.email,
      ip: ctx.ip,
      userId: user.id,
    });

    const tokens = await this.tokens.createSession(user.id, user.role, ctx.ip, ctx.userAgent);
    const profile = await this.users.profile(user.id);

    await this.audit.record(
      {
        action: 'LOGIN',
        module: 'Auth',
        resourceId: user.id,
        resourceType: 'User',
        description: `Connexion réussie pour ${user.email}`,
        severity: 'info',
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
      },
      { id: user.id, email: user.email },
    );

    if (!wasVerified) {
      void this.mail
        .send('welcome', user.email, { firstName: user.firstName })
        .catch((error: unknown) =>
          this.logger.error(
            'Welcome email failed',
            error instanceof Error ? error.message : String(error),
          ),
        );
    }

    return { user: profile, tokens };
  }

  async refresh(rawToken: string | undefined, ctx: RequestContext) {
    if (!rawToken) {
      throw new BusinessException(
        ERROR_CODES.TOKEN_INVALID,
        'Jeton de rafraîchissement absent.',
        401,
      );
    }

    const rotated = await this.tokens.rotate(rawToken, ctx.ip, ctx.userAgent);
    const user = await this.users.findById(rotated.userId);
    if (!user || user.status !== 'active' || user.deletedAt) {
      await this.tokens.revokeSession(rotated.sessionId, 'user_inactive');
      throw new BusinessException(
        ERROR_CODES.TOKEN_INVALID,
        'Session invalide.',
        401,
      );
    }

    return {
      user: await this.users.profile(user.id),
      tokens: rotated,
    };
  }

  async logout(user: AuthenticatedUser, ctx: RequestContext) {
    await this.tokens.revokeSession(user.sessionId, 'logout');
    await this.audit.record(
      {
        action: 'LOGOUT',
        module: 'Auth',
        resourceId: user.id,
        resourceType: 'User',
        description: `Déconnexion de ${user.email}`,
        severity: 'info',
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
      },
      { id: user.id, email: user.email },
    );
    return { loggedOut: true };
  }

  async logoutAll(user: AuthenticatedUser, ctx: RequestContext) {
    await this.tokens.revokeAllForUser(user.id, 'logout_all');
    await this.audit.record(
      {
        action: 'LOGOUT',
        module: 'Auth',
        resourceId: user.id,
        resourceType: 'User',
        description: `Déconnexion de toutes les sessions de ${user.email}`,
        severity: 'warning',
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
      },
      { id: user.id, email: user.email },
    );
    return { loggedOut: true };
  }

  async sessions(user: AuthenticatedUser) {
    const sessions = await this.tokens.listSessions(user.id);
    return sessions.map((session) => ({
      ...session,
      current: session.sessionId === user.sessionId,
    }));
  }

  async sessionHistory(user: AuthenticatedUser) {
    return this.tokens.history(user.id);
  }

  async revokeSession(user: AuthenticatedUser, sessionId: string) {
    const sessions = await this.tokens.listSessions(user.id);
    if (!sessions.some((session) => session.sessionId === sessionId)) {
      throw BusinessException.notFound('Session');
    }
    await this.tokens.revokeSession(sessionId, 'revoked_by_user');
    return { revoked: true };
  }

  /** Internal service-to-service check used by FastAPI before trusting a JWT sid. */
  async introspectSession(dto: { userId: string; sessionId: string }) {
    return { active: await this.tokens.isSessionActive(dto.userId, dto.sessionId) };
  }

  async me(user: AuthenticatedUser) {
    const profile = await this.users.profile(user.id);
    const sessions = await this.tokens.listSessions(user.id);
    return {
      user: profile,
      permissions: profile.permissions,
      activeSessions: sessions.filter((session) => !session.revoked && session.expiresAt > new Date())
        .length,
    };
  }

  async forgotPassword(dto: ForgotPasswordDto, ctx: RequestContext) {
    await this.captcha.assertValid(dto.captchaToken, ctx.ip, CAPTCHA_ACTIONS.forgotPassword);
    const email = normalizeEmail(dto.email);
    const user = await this.users.findByEmail(email);

    if (user && user.status === 'active') {
      await this.resetModel.updateMany(
        { userId: user._id, usedAt: null },
        { $set: { usedAt: new Date() } },
      );
      const challenge = await this.otp.create(user.id, 'password_reset', ctx);
      // #F7: the challenge reference travels only through the trusted email
      // channel. The HTTP response below stays identical for every address.
      await this.sendOtpMail('reset-password', user, challenge.code, ctx, challenge.challenge.id);
      void this.audit.record(
        {
          action: 'UPDATE',
          module: 'Auth',
          resourceId: user.id,
          resourceType: 'User',
          description: `Demande de réinitialisation de mot de passe pour ${email}`,
          severity: 'warning',
          ipAddress: ctx.ip,
          userAgent: ctx.userAgent,
        },
        { id: user.id, email },
      );
    }

    return {
      sent: true,
      message: 'Si un compte existe avec cet email, un code de réinitialisation a été envoyé.',
    };
  }

  async verifyResetOtp(dto: VerifyResetOtpDto, ctx: RequestContext) {
    const challenge = await this.otp.verify(dto.challengeId, dto.code, 'password_reset');
    const user = await this.users.findById(challenge.userId.toString());
    if (!user || user.status !== 'active') throw this.invalidCredentials();

    const ticket = randomToken(32);
    const ttlSeconds = this.config.get<number>('auth.passwordResetTtlSeconds') ?? 600;
    await this.resetModel.create({
      userId: user._id,
      ticketHash: sha256(ticket),
      expiresAt: new Date(Date.now() + ttlSeconds * 1000),
      ip: ctx.ip,
    });

    return { resetTicket: ticket, expiresIn: ttlSeconds };
  }

  async resetPassword(dto: ResetPasswordDto, ctx: RequestContext) {
    const record = await this.resetModel.findOne({
      ticketHash: sha256(dto.resetTicket),
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });
    if (!record) {
      throw new BusinessException(
        ERROR_CODES.TOKEN_INVALID,
        'Lien de réinitialisation invalide ou expiré.',
        400,
      );
    }

    const user = await this.users.findById(record.userId.toString(), true);
    if (!user || user.status !== 'active') throw this.invalidCredentials();

    const errors = validatePasswordPolicy(dto.password, { email: user.email });
    if (errors.length > 0) {
      throw new BusinessException(ERROR_CODES.VALIDATION_ERROR, errors[0]!, 400, errors);
    }
    if (await this.passwords.verify(user.passwordHash, dto.password)) {
      throw BusinessException.business('Le nouveau mot de passe doit être différent du mot de passe actuel.');
    }

    // Consume only after every validation passed: an invalid password must not
    // burn a still-usable ticket. The atomic claim still blocks two concurrent
    // resets from both changing the password.
    const claimed = await this.resetModel.findOneAndUpdate(
      { _id: record._id, usedAt: null, expiresAt: { $gt: new Date() } },
      { $set: { usedAt: new Date() } },
      { new: false },
    );
    if (!claimed) {
      throw new BusinessException(
        ERROR_CODES.TOKEN_INVALID,
        'Lien de réinitialisation déjà utilisé.',
        400,
      );
    }

    await this.users.setPassword(user.id, await this.passwords.hash(dto.password), {
      revokeAllSessions: true,
    });
    await this.mail.send('password-changed', user.email, {
      firstName: user.firstName,
      at: new Date().toISOString(),
      ip: ctx.ip,
    });
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Auth',
        resourceId: user.id,
        resourceType: 'User',
        description: `Mot de passe réinitialisé pour ${user.email}`,
        severity: 'critical',
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
      },
      { id: user.id, email: user.email },
    );

    return { reset: true };
  }

  async changePassword(
    actor: AuthenticatedUser,
    dto: ChangePasswordDto,
    ctx: RequestContext,
  ) {
    const user = await this.users.findById(actor.id, true);
    if (!user) throw BusinessException.notFound('Utilisateur');

    if (!(await this.passwords.verify(user.passwordHash, dto.currentPassword))) {
      throw new BusinessException(
        ERROR_CODES.INVALID_CREDENTIALS,
        'Mot de passe actuel incorrect.',
        400,
      );
    }

    const errors = validatePasswordPolicy(dto.newPassword, { email: user.email });
    if (errors.length > 0) {
      throw new BusinessException(ERROR_CODES.VALIDATION_ERROR, errors[0]!, 400, errors);
    }
    if (await this.passwords.verify(user.passwordHash, dto.newPassword)) {
      throw BusinessException.business('Le nouveau mot de passe doit être différent du mot de passe actuel.');
    }

    await this.users.setPassword(user.id, await this.passwords.hash(dto.newPassword), {
      revokeAllSessions: true,
      keepSessionId: actor.sessionId,
    });
    await this.mail.send('password-changed', user.email, {
      firstName: user.firstName,
      at: new Date().toISOString(),
      ip: ctx.ip,
    });
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Auth',
        resourceId: user.id,
        resourceType: 'User',
        description: `Mot de passe modifié par ${user.email}`,
        severity: 'warning',
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
      },
      { id: user.id, email: user.email },
    );

    return { changed: true };
  }

  async resendOtp(dto: ResendOtpDto, ctx: RequestContext) {
    const challenge = await this.otp.findById(dto.challengeId);
    if (!challenge) {
      throw new BusinessException(ERROR_CODES.OTP_INVALID, 'Demande de code invalide.', 400);
    }
    const user = await this.users.findById(challenge.userId.toString());
    if (!user || user.status !== 'active') throw this.invalidCredentials();

    const resent = await this.otp.resend(dto.challengeId, ctx);
    const template =
      resent.challenge.purpose === 'login'
        ? 'login-otp'
        : resent.challenge.purpose === 'password_reset'
          ? 'reset-password'
          : 'verify-email';
    await this.sendOtpMail(
      template,
      user,
      resent.code,
      ctx,
      resent.challenge.purpose === 'password_reset' ? resent.challenge.id : undefined,
    );

    return {
      sent: true,
      expiresIn: this.otp.expiresInSeconds(),
      resendCooldown: this.otp.resendCooldownSeconds(),
      resendsRemaining: Math.max(0, this.otp.maxResends() - resent.challenge.resends),
    };
  }

  /**
   * One response shape for every registration outcome (created, duplicate,
   * race). The masked address is derived from the submitted email, which the
   * caller already knows, so it leaks nothing about account existence.
   */
  private registrationResponse(email: string) {
    return {
      registered: true,
      message: 'Si les informations sont valides, un email a été envoyé.',
      email: maskEmail(email),
    };
  }

  private async sendOtpMail(
    template: 'login-otp' | 'reset-password' | 'verify-email',
    user: { email: string; firstName: string },
    code: string,
    ctx: RequestContext,
    challengeId?: string,
  ): Promise<void> {
    try {
      await this.mail.send(template, user.email, {
        firstName: user.firstName,
        code,
        expiresMinutes: Math.max(1, Math.ceil(this.otp.expiresInSeconds() / 60)),
        ...(challengeId ? { challengeId } : {}),
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (error) {
      this.logger.error(
        `Failed to send ${template} email`,
        error instanceof Error ? error.message : String(error),
      );
      throw BusinessException.business(
        "L'envoi de l'email a échoué. Veuillez réessayer dans quelques instants.",
      );
    }
  }

  private invalidCredentials(): BusinessException {
    return new BusinessException(
      ERROR_CODES.INVALID_CREDENTIALS,
      'Email ou mot de passe incorrect.',
      401,
    );
  }
}
