/**
 * Access token storage: memory only.
 *
 * The refresh token stays in an HttpOnly cookie set by NestJS and is never
 * readable (nor writable) by JavaScript. Persisting the access token in
 * localStorage would expose it to XSS, so it lives in this module instead.
 */
let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token && token.length > 0 ? token : null;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function clearAccessToken(): void {
  accessToken = null;
}
