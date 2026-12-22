import type { Request, Response } from 'express';
import type { AppConfig } from '../config/env.js';

export const ACCESS_COOKIE_NAME = 'krikbuzz_access';
export const REFRESH_COOKIE_NAME = 'krikbuzz_refresh';

export function parseCookies(req: Request): Record<string, string> {
  const header = req.header('cookie');
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function setAuthCookies(
  res: Response,
  config: AppConfig,
  tokens: { token: string; refreshToken?: string },
): void {
  const baseOpts = {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax' as const,
    path: '/',
  };
  res.cookie(ACCESS_COOKIE_NAME, tokens.token, {
    ...baseOpts,
    maxAge: 2 * 60 * 60 * 1000, // 2 hours
  });
  if (tokens.refreshToken) {
    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
      ...baseOpts,
      path: '/api/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });
  }
}

export function clearAuthCookies(res: Response, config: AppConfig): void {
  const baseOpts = {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax' as const,
  };
  res.clearCookie(ACCESS_COOKIE_NAME, { ...baseOpts, path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { ...baseOpts, path: '/api/auth' });
}
