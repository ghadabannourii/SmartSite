import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { BusinessException, ERROR_CODES } from '../exceptions/business.exception.js';

interface NormalizedError {
  status: number;
  code: string;
  message: string;
  errors: unknown[];
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { requestId?: string }>();
    const normalized = this.normalize(exception);
    const isProduction = process.env.NODE_ENV === 'production';

    if (normalized.status >= 500) {
      this.logger.error(
        `${request.method} ${request.originalUrl} -> ${normalized.status} [${normalized.code}]`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.logger.warn(
        `${request.method} ${request.originalUrl} -> ${normalized.status} [${normalized.code}] ${normalized.message}`,
      );
    }

    if (response.headersSent) return;

    response.status(normalized.status).json({
      success: false,
      message: normalized.message,
      code: normalized.code,
      errors: normalized.errors,
      requestId: request.requestId ?? null,
      ...(isProduction
        ? {}
        : { timestamp: new Date().toISOString(), path: request.originalUrl }),
    });
  }

  private normalize(exception: unknown): NormalizedError {
    if (exception instanceof BusinessException) {
      return {
        status: exception.getStatus(),
        code: exception.code,
        message: (exception.getResponse() as { message: string }).message,
        errors: exception.details ? [exception.details] : [],
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        return { status, code: this.codeForStatus(status), message: body, errors: [] };
      }
      const record = body as Record<string, unknown>;
      const rawMessage = record.message;
      const messages = Array.isArray(rawMessage)
        ? rawMessage.map(String)
        : [String(rawMessage ?? exception.message)];
      return {
        status,
        code: status === 429 ? ERROR_CODES.RATE_LIMITED : this.codeForStatus(status),
        message:
          status === 429
            ? 'Trop de requêtes. Veuillez réessayer dans quelques instants.'
            : messages.join('; '),
        errors: Array.isArray(rawMessage) ? rawMessage : [],
      };
    }

    const mongo = exception as {
      name?: string;
      code?: number;
      keyValue?: Record<string, unknown>;
      errors?: Record<string, { message?: string }>;
      message?: string;
    };

    if (mongo?.code === 11000) {
      const field = mongo.keyValue ? Object.keys(mongo.keyValue).join(', ') : 'valeur';
      return {
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.CONFLICT,
        message: `Une ressource avec cette ${field} existe déjà.`,
        errors: [],
      };
    }

    if (mongo?.name === 'ValidationError') {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Données invalides.',
        errors: Object.values(mongo.errors ?? {}).map((item) => item.message),
      };
    }

    if (mongo?.name === 'CastError') {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Identifiant ou valeur invalide.',
        errors: [],
      };
    }

    if (mongo?.name === 'MongoServerError' && /transaction/i.test(mongo.message ?? '')) {
      return {
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.CONFLICT,
        message: 'Opération concurrente détectée, veuillez réessayer.',
        errors: [],
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'Une erreur interne est survenue.',
      errors: [],
    };
  }

  private codeForStatus(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return ERROR_CODES.VALIDATION_ERROR;
      case HttpStatus.UNAUTHORIZED:
        return ERROR_CODES.UNAUTHORIZED;
      case HttpStatus.FORBIDDEN:
        return ERROR_CODES.FORBIDDEN;
      case HttpStatus.NOT_FOUND:
        return ERROR_CODES.NOT_FOUND;
      case HttpStatus.CONFLICT:
        return ERROR_CODES.CONFLICT;
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return ERROR_CODES.BUSINESS_RULE;
      case HttpStatus.TOO_MANY_REQUESTS:
        return ERROR_CODES.RATE_LIMITED;
      default:
        return ERROR_CODES.INTERNAL_ERROR;
    }
  }
}
