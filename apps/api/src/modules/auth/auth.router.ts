import { Router } from 'express';
import {
  loginSchema,
  refreshSessionSchema,
  signupSchema,
  updateProfileSchema,
} from '@krikbuzz/shared';
import type { AuthService } from './auth.service.js';
import type { DatabaseClient } from '../../db/client.js';
import type { AppConfig } from '../../config/env.js';
import { asyncHandler, AppError } from '../../middleware/errors.js';
import { createAuthMiddleware, extractAuthToken } from '../../middleware/auth.js';
import {
  clearAuthCookies,
  parseCookies,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
} from '../../middleware/cookies.js';

export function createAuthRouter(
  authService: AuthService,
  db: DatabaseClient,
  config: AppConfig,
): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(authService);

  router.post(
    '/signup',
    asyncHandler(async (req, res) => {
      const parsed = signupSchema.parse(req.body);
      const result = await authService.signup(parsed);
      setAuthCookies(res, config, result);
      res.status(201).json(result);
    }),
  );

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.parse(req.body);
      const result = await authService.login(parsed);
      setAuthCookies(res, config, result);
      res.status(200).json(result);
    }),
  );

  router.post(
    '/refresh',
    asyncHandler(async (req, res) => {
      const cookieRefresh = parseCookies(req)[REFRESH_COOKIE_NAME];
      const rawToken =
        typeof req.body?.refreshToken === 'string' && req.body.refreshToken.trim()
          ? req.body.refreshToken
          : cookieRefresh;
      const parsed = refreshSessionSchema.parse({ refreshToken: rawToken });
      const result = await authService.refresh(parsed.refreshToken);
      setAuthCookies(res, config, result);
      res.status(200).json(result);
    }),
  );

  router.post(
    '/logout',
    asyncHandler(async (req, res) => {
      const extracted = extractAuthToken(req);
      await authService.logout(extracted?.token);
      clearAuthCookies(res, config);
      res.status(200).json({ ok: true });
    }),
  );

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      res.status(200).json({ user: req.user });
    }),
  );

  router.patch(
    '/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      const parsed = updateProfileSchema.parse(req.body);
      const updates: string[] = [];
      const values: unknown[] = [];
      if (parsed.name !== undefined) {
        values.push(parsed.name);
        updates.push(`name = $${values.length}`);
      }
      if (parsed.avatarUrl !== undefined) {
        values.push(parsed.avatarUrl);
        updates.push(`avatar_url = $${values.length}`);
      }
      if (updates.length === 0) {
        throw new AppError(400, 'No profile fields to update', 'EMPTY_UPDATE');
      }
      values.push(req.user!.id);
      const result = await db.query<{
        id: string;
        name: string;
        email: string;
        role: 'fan' | 'admin';
        avatar_url: string | null;
      }>(
        `UPDATE public.profiles SET ${updates.join(', ')} WHERE id = $${values.length}
         RETURNING id, name, email, role, avatar_url`,
        values,
      );
      const row = result.rows[0]!;
      res.status(200).json({
        user: {
          id: row.id,
          name: row.name,
          email: row.email,
          role: row.role,
          avatarUrl: row.avatar_url,
        },
      });
    }),
  );

  return router;
}
