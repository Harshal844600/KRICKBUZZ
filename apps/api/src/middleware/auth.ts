import type { NextFunction, Request, Response } from 'express';
import type { AuthUser, UserRole } from '@krikbuzz/shared';
import type { AppConfig } from '../config/env.js';
import type { AuthService } from '../modules/auth/auth.service.js';
import { ACCESS_COOKIE_NAME, parseCookies } from './cookies.js';
import { AppError } from './errors.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      accessToken?: string;
      authSource?: 'bearer' | 'cookie';
    }
  }
}

export function extractBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0]?.toLowerCase() !== 'bearer' || !parts[1]) {
    return null;
  }
  return parts[1].trim();
}

export function extractAuthToken(req: Request): { token: string; source: 'bearer' | 'cookie' } | null {
  const bearer = extractBearerToken(req);
  if (bearer) return { token: bearer, source: 'bearer' };
  const cookies = parseCookies(req);
  const cookieToken = cookies[ACCESS_COOKIE_NAME];
  if (cookieToken) return { token: cookieToken, source: 'cookie' };
  return null;
}

/**
 * CSRF protection for cookie-authenticated mutations:
 * Bearer-header requests are immune to browser CSRF; cookie-only mutating requests
 * carrying an Origin header from a disallowed origin are rejected in production.
 */
export function createCsrfOriginCheck(config: AppConfig) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }
    if (extractBearerToken(req)) {
      next();
      return;
    }
    const cookies = parseCookies(req);
    if (!cookies[ACCESS_COOKIE_NAME] && !req.path.endsWith('/refresh')) {
      next();
      return;
    }
    const origin = req.header('origin');
    if (
      origin &&
      config.isProd &&
      !config.corsOrigins.includes('*') &&
      !config.corsOrigins.includes(origin)
    ) {
      next(new AppError(403, 'Untrusted origin rejected by CSRF protection', 'CSRF_ORIGIN_REJECTED'));
      return;
    }
    next();
  };
}

export function createAuthMiddleware(authService: AuthService) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const extracted = extractAuthToken(req);
      if (!extracted) {
        next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
        return;
      }
      const user = await authService.verifyAccessToken(extracted.token);
      req.user = user;
      req.accessToken = extracted.token;
      req.authSource = extracted.source;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function createOptionalAuthMiddleware(authService: AuthService) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const extracted = extractAuthToken(req);
    if (!extracted) {
      next();
      return;
    }
    try {
      req.user = await authService.verifyAccessToken(extracted.token);
      req.accessToken = extracted.token;
      req.authSource = extracted.source;
    } catch {
      // Optional auth ignores invalid tokens and proceeds anonymously
    }
    next();
  };
}

export function requireRole(role: UserRole) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
      return;
    }
    if (req.user.role !== role) {
      next(new AppError(403, 'Forbidden: insufficient permissions', 'FORBIDDEN'));
      return;
    }
    next();
  };
}
