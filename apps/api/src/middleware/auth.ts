import type { NextFunction, Request, Response } from 'express';
import type { AuthUser, UserRole } from '@krikbuzz/shared';
import type { AuthService } from '../modules/auth/auth.service.js';
import { AppError } from './errors.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      accessToken?: string;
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

export function createAuthMiddleware(authService: AuthService) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
        return;
      }
      const user = await authService.verifyAccessToken(token);
      req.user = user;
      req.accessToken = token;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function createOptionalAuthMiddleware(authService: AuthService) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req);
    if (!token) {
      next();
      return;
    }
    try {
      req.user = await authService.verifyAccessToken(token);
      req.accessToken = token;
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
