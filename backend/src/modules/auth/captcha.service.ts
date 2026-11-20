import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BusinessException, ERROR_CODES } from '../../common/exceptions/business.exception.js';

/** Actions that the frontend must use when minting a reCAPTCHA v3 token. */
export const CAPTCHA_ACTIONS = {
  register: 'register',
  login: 'login',
  forgotPassword: 'forgot_password',
} as const;

interface RecaptchaResponse {
  success: boolean;
  score?: number;
  action?: string;
  hostname?: string;
  challenge_ts?: string;
  'error-codes'?: string[];
}

/**
 * Google reCAPTCHA v2/v3 verification.
 * When disabled (development/test only), the check is skipped — production
 * boot is refused by `validateEnvironment` if CAPTCHA is disabled.
 */
@Injectable()
export class CaptchaService {
  private readonly logger = new Logger(CaptchaService.name);

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return this.config.get<boolean>('recaptcha.enabled') ?? false;
  }

  async assertValid(
    token: string | undefined,
    remoteIp?: string,
    expectedAction?: string,
  ): Promise<void> {
    if (!this.enabled) return;

    if (!token || token.trim().length === 0) {
      throw this.failure('Le CAPTCHA est obligatoire.');
    }

    const secret = this.config.get<string>('recaptcha.secretKey');
    if (!secret) {
      this.logger.error('RECAPTCHA_ENABLED is true but RECAPTCHA_SECRET_KEY is missing.');
      throw this.failure('Le CAPTCHA est momentanément indisponible.');
    }

    const body = new URLSearchParams({ secret, response: token });
    if (remoteIp) body.set('remoteip', remoteIp);

    let payload: RecaptchaResponse;
    try {
      const response = await fetch(
        this.config.get<string>('recaptcha.verifyUrl') ??
          'https://www.google.com/recaptcha/api/siteverify',
        {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body,
          signal: AbortSignal.timeout(5_000),
        },
      );
      payload = (await response.json()) as RecaptchaResponse;
    } catch (error) {
      this.logger.error(
        'reCAPTCHA verification request failed',
        error instanceof Error ? error.message : String(error),
      );
      throw this.failure('Le CAPTCHA est momentanément indisponible.');
    }

    if (!payload.success) {
      this.logger.warn(`reCAPTCHA rejected: ${(payload['error-codes'] ?? []).join(', ')}`);
      throw this.failure('La vérification CAPTCHA a échoué.');
    }

    const minScore = this.config.get<number>('recaptcha.minScore') ?? 0.5;
    if (typeof payload.score === 'number' && payload.score < minScore) {
      throw this.failure('La vérification CAPTCHA a échoué.');
    }

    const expectedHostname = this.config.get<string | undefined>('recaptcha.expectedHostname');
    if (expectedHostname && payload.hostname && payload.hostname !== expectedHostname) {
      throw this.failure('La vérification CAPTCHA a échoué.');
    }

    // Bind a v3 token to the endpoint that requested it, so a token minted for
    // another form cannot be replayed here. v2 checkbox tokens carry neither
    // `score` nor `action`; they keep working unchanged.
    const isV3 = typeof payload.score === 'number' || typeof payload.action === 'string';
    if (expectedAction && isV3 && payload.action !== expectedAction) {
      throw this.failure('La vérification CAPTCHA a échoué.');
    }
  }

  private failure(message: string): BusinessException {
    return new BusinessException(ERROR_CODES.CAPTCHA_FAILED, message, 400);
  }
}
