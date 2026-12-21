import type { CookieOptions, Response } from 'express';
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_SECONDS } from './auth.service.js';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';

/**
 * The browser reaches the API under `/api` (the Vite proxy in development, a reverse proxy in
 * production) and the prefix is stripped before Nest sees the request. Cookie paths are matched
 * by the browser, so the refresh cookie uses the public path: it is only sent to the auth
 * endpoints, never with ordinary API calls.
 */
export const REFRESH_COOKIE_PATH = '/api/auth';

function baseOptions(): CookieOptions {
  return {
    httpOnly: true, // JavaScript cannot read it, so an XSS bug cannot steal it
    sameSite: 'strict', // never sent on cross-site requests (CSRF protection)
    secure: process.env.NODE_ENV === 'production', // HTTPS only outside local development
  };
}

export function setSessionCookies(
  response: Response,
  tokens: { accessToken: string; refreshToken: string },
): void {
  response.cookie(ACCESS_COOKIE, tokens.accessToken, {
    ...baseOptions(),
    path: '/',
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  });
  response.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...baseOptions(),
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
}

export function clearSessionCookies(response: Response): void {
  // A cookie is only removed when name, path and flags match the ones it was set with.
  response.clearCookie(ACCESS_COOKIE, { ...baseOptions(), path: '/' });
  response.clearCookie(REFRESH_COOKIE, { ...baseOptions(), path: REFRESH_COOKIE_PATH });
}
