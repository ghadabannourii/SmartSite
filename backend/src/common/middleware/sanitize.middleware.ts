import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

type Sanitizable = Record<string, unknown> | unknown[];

/**
 * Defence in depth against NoSQL operator injection.
 * DTO whitelisting already rejects unknown fields; this strips dangerous keys
 * before they can ever reach a Mongoose query.
 */
@Injectable()
export class SanitizeMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    if (req.body && typeof req.body === 'object') {
      req.body = sanitize(req.body as Sanitizable);
    }
    // Query strings are strings in Express, but guard anyway.
    if (req.query && typeof req.query === 'object') {
      sanitizeInPlace(req.query as Record<string, unknown>);
    }
    next();
  }
}

function sanitize(value: Sanitizable): Sanitizable {
  if (Array.isArray(value)) return value.map((item) => sanitize(item as Sanitizable));
  const output: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key.startsWith('$') || key === '__proto__' || key === 'constructor' || key.includes('.')) {
      continue;
    }
    output[key] = item && typeof item === 'object' ? sanitize(item as Sanitizable) : item;
  }
  return output;
}

function sanitizeInPlace(value: Record<string, unknown>): void {
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key === '__proto__' || key.includes('.')) {
      delete value[key];
      continue;
    }
    const item = value[key];
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      sanitizeInPlace(item as Record<string, unknown>);
    }
  }
}
