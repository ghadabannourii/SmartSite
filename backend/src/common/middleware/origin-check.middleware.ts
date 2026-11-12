import { ForbiddenException, Injectable, type NestMiddleware } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';

/**
 * CSRF defence complementing SameSite=strict cookies: any state-changing
 * request that carries an Origin header must come from an allow-listed origin.
 */
@Injectable()
export class OriginCheckMiddleware implements NestMiddleware {
  private readonly allowed: Set<string>;

  constructor(config: ConfigService) {
    this.allowed = new Set(config.getOrThrow<string[]>('app.corsOrigins'));
  }

  use(req: Request, _res: Response, next: NextFunction): void {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();

    const origin = req.headers.origin;
    if (!origin) return next();
    if (!this.allowed.has(origin)) {
      throw new ForbiddenException('Origine non autorisée.');
    }
    return next();
  }
}
