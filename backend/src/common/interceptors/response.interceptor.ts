import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { map, type Observable } from 'rxjs';
import { RESPONSE_MESSAGE_KEY } from '../decorators/index.js';

export interface ApiEnvelope<T> {
  success: true;
  message: string;
  data: T | null;
  meta: unknown;
}

const DEFAULT_MESSAGES: Record<string, string> = {
  GET: 'Ressource récupérée avec succès.',
  POST: 'Ressource créée avec succès.',
  PATCH: 'Ressource mise à jour avec succès.',
  PUT: 'Ressource mise à jour avec succès.',
  DELETE: 'Ressource supprimée avec succès.',
};

@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiEnvelope<T> | T> {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<ApiEnvelope<T> | T> {
    return next.handle().pipe(
      map((payload) => {
        // Binary/CSV payloads are streamed untouched.
        if (payload instanceof StreamableFile || Buffer.isBuffer(payload)) return payload;

        const http = context.switchToHttp();
        const request = http.getRequest<Request>();
        const response = http.getResponse<{ statusCode: number }>();
        const custom = this.reflector.getAllAndOverride<string>(RESPONSE_MESSAGE_KEY, [
          context.getHandler(),
          context.getClass(),
        ]);
        const message =
          custom ??
          DEFAULT_MESSAGES[request.method] ??
          (response.statusCode === 201 ? 'Ressource créée avec succès.' : 'Succès.');

        if (
          payload &&
          typeof payload === 'object' &&
          'data' in (payload as Record<string, unknown>) &&
          'meta' in (payload as Record<string, unknown>)
        ) {
          const page = payload as unknown as { data: T; meta: unknown };
          return { success: true, message, data: page.data, meta: page.meta };
        }

        return { success: true, message, data: (payload ?? null) as T, meta: null };
      }),
    );
  }
}
