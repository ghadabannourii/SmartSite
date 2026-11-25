/**
 * Minimal HTTP client for the NestJS API.
 *
 * The backend wraps successful responses in `{ success, message, data, meta }`
 * and failures in `{ success: false, code, message, errors, requestId }`.
 * This module unwraps the envelope, keeps the refresh token in an HttpOnly
 * cookie (`credentials: 'include'`) and coalesces concurrent 401 refreshes:
 * NestJS rotates refresh tokens and treats a reused token as theft, so two
 * parallel refreshes would revoke the whole session family.
 */
import { apiBaseUrl } from './auth-config';
import { clearAccessToken, getAccessToken, setAccessToken } from './auth-token';

const REFRESH_PATH = '/auth/refresh';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors?: unknown;
  readonly requestId?: string;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    errors?: unknown;
    requestId?: string;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.errors = params.errors;
    this.requestId = params.requestId;
  }

  static from(
    status: number,
    payload: Record<string, unknown> | null,
    requestId?: string | null,
  ): ApiError {
    const fallbackCode =
      status === 401
        ? 'UNAUTHORIZED'
        : status === 403
          ? 'FORBIDDEN'
          : status === 429
            ? 'RATE_LIMITED'
            : status >= 500
              ? 'INTERNAL_ERROR'
              : 'VALIDATION_ERROR';
    return new ApiError({
      status,
      code: String(payload?.code ?? fallbackCode),
      message: String(payload?.message ?? `Erreur HTTP ${status}`),
      errors: payload?.errors,
      requestId: requestId ?? (payload?.requestId ? String(payload.requestId) : undefined),
    });
  }
}

interface ApiEnvelope<T> {
  success?: boolean;
  message?: string;
  data?: T | null;
  meta?: unknown;
  code?: string;
  errors?: unknown;
  requestId?: string;
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body' | 'headers'> {
  /** JSON-serialised request body (the client always sets Content-Type). */
  body?: unknown;
  headers?: Record<string, string>;
  /** Attach the in-memory bearer token when available. Default: true. */
  auth?: boolean;
  /** Try one cookie-based refresh then retry once on 401. Default: true. */
  retryOn401?: boolean;
}

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${apiBaseUrl()}/${path.replace(/^\/+/, '')}`;
}

async function readPayload(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await response.json();
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

let refreshInFlight: Promise<string | null> | null = null;

/** Single-flight refresh: every concurrent 401 awaits the same POST. */
export function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch(buildUrl(REFRESH_PATH), {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        if (!response.ok) {
          clearAccessToken();
          return null;
        }
        const payload = await readPayload(response);
        const token = (payload?.data as { tokens?: { accessToken?: string } } | undefined)?.tokens
          ?.accessToken;
        setAccessToken(token ?? null);
        return token ?? null;
      } catch {
        clearAccessToken();
        return null;
      }
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function send<T>(
  path: string,
  options: ApiRequestOptions,
  allowRefresh: boolean,
): Promise<T> {
  const { body, headers, auth = true, retryOn401 = true, ...rest } = options;
  const token = auth ? getAccessToken() : null;
  const response = await fetch(buildUrl(path), {
    ...rest,
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const payload = await readPayload(response);
  if (
    response.status === 401 &&
    allowRefresh &&
    retryOn401 &&
    !path.startsWith(REFRESH_PATH)
  ) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return send<T>(path, options, false);
  }

  if (!response.ok || payload?.success === false) {
    throw ApiError.from(
      response.status,
      payload,
      response.headers?.get?.('x-request-id'),
    );
  }

  // Paginated endpoints put `{ data, meta }` in the envelope: keep the meta
  // alongside the rows so adapters can rebuild their PaginatedResult.
  if (payload?.meta !== undefined && payload.meta !== null) {
    return { data: payload.data ?? [], meta: payload.meta } as T;
  }
  return (payload?.data ?? null) as T;
}

export function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  return send<T>(path, options, true);
}
