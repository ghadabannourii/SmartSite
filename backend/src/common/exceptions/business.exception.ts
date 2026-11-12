import { HttpException, HttpStatus } from '@nestjs/common';

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  BUSINESS_RULE: 'BUSINESS_RULE',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  CAPTCHA_FAILED: 'CAPTCHA_FAILED',
  OTP_INVALID: 'OTP_INVALID',
  OTP_EXPIRED: 'OTP_EXPIRED',
  OTP_TOO_MANY_ATTEMPTS: 'OTP_TOO_MANY_ATTEMPTS',
  TOKEN_INVALID: 'TOKEN_INVALID',
  TOKEN_REUSED: 'TOKEN_REUSED',
  INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
  INVALID_TRANSITION: 'INVALID_TRANSITION',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/**
 * Domain error carrying a stable machine-readable code.
 * Controllers stay thin; services throw this and the global filter formats it.
 */
export class BusinessException extends HttpException {
  constructor(
    public readonly code: ErrorCode | string,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    public readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }

  static notFound(resource: string): BusinessException {
    return new BusinessException(
      ERROR_CODES.NOT_FOUND,
      `${resource} introuvable.`,
      HttpStatus.NOT_FOUND,
    );
  }

  static forbidden(message = 'Accès refusé.'): BusinessException {
    return new BusinessException(ERROR_CODES.FORBIDDEN, message, HttpStatus.FORBIDDEN);
  }

  static conflict(message: string): BusinessException {
    return new BusinessException(ERROR_CODES.CONFLICT, message, HttpStatus.CONFLICT);
  }

  static business(message: string, details?: unknown): BusinessException {
    return new BusinessException(
      ERROR_CODES.BUSINESS_RULE,
      message,
      HttpStatus.UNPROCESSABLE_ENTITY,
      details,
    );
  }

  static invalidTransition(from: string, to: string): BusinessException {
    return new BusinessException(
      ERROR_CODES.INVALID_TRANSITION,
      `Transition de statut invalide : ${from} → ${to}.`,
      HttpStatus.CONFLICT,
    );
  }
}
