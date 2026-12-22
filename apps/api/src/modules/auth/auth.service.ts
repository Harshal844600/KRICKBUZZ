import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SignJWT, jwtVerify } from 'jose';
import type { AuthResponse, AuthUser, UserRole } from '@krikbuzz/shared';
import type { AppConfig } from '../../config/env.js';
import type { DatabaseClient } from '../../db/client.js';
import { AppError } from '../../middleware/errors.js';

interface ProfileRow {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar_url: string | null;
}

const JWT_ISSUER = 'krikbuzz-live-local-dev';
const JWT_AUDIENCE = 'krikbuzz-live-users';

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export class AuthService {
  readonly mode: 'supabase' | 'local-dev';
  private supabaseAnon: SupabaseClient | null = null;
  private supabaseAdmin: SupabaseClient | null = null;
  private jwtSecret: Uint8Array;

  constructor(
    private readonly db: DatabaseClient,
    private readonly config: AppConfig,
  ) {
    this.jwtSecret = new TextEncoder().encode(config.localDevJwtSecret);

    // Avoid split-brain: only use remote Supabase Auth when backed by real DATABASE_URL
    // (or when local dev fallback is disabled / in production).
    const useSupabaseAuth =
      config.hasSupabaseAuth &&
      (config.isProd || Boolean(config.databaseUrl) || !config.allowLocalDevAuth);

    if (useSupabaseAuth) {
      this.mode = 'supabase';
      if (config.supabaseAnonKey) {
        this.supabaseAnon = createClient(config.supabaseUrl, config.supabaseAnonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
      }
      if (config.supabaseServiceRoleKey) {
        this.supabaseAdmin = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
      }
    } else if (!config.isProd && config.allowLocalDevAuth) {
      this.mode = 'local-dev';
    } else {
      throw new Error(
        'Supabase Auth credentials are required (SUPABASE_URL + SUPABASE_ANON_KEY/SUPABASE_SERVICE_ROLE_KEY).',
      );
    }
  }

  private mapProfile(row: ProfileRow): AuthUser {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      avatarUrl: row.avatar_url,
    };
  }

  private async ensureProfile(
    userId: string,
    email: string,
    name: string,
  ): Promise<AuthUser> {
    const normalizedEmail = email.trim().toLowerCase();
    const initialRole: UserRole = this.config.adminBootstrapEmails.has(normalizedEmail)
      ? 'admin'
      : 'fan';

    const existing = await this.db.query<ProfileRow>(
      'SELECT id, name, email, role, avatar_url FROM public.profiles WHERE id = $1',
      [userId],
    );
    if (existing.rows[0]) {
      return this.mapProfile(existing.rows[0]);
    }

    const inserted = await this.db.query<ProfileRow>(
      `INSERT INTO public.profiles (id, name, email, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name
       RETURNING id, name, email, role, avatar_url`,
      [userId, name.trim(), normalizedEmail, initialRole],
    );
    return this.mapProfile(inserted.rows[0]!);
  }

  private async issueLocalJwt(user: AuthUser): Promise<{ token: string; refreshToken: string }> {
    const token = await new SignJWT({ email: user.email, role: user.role, typ: 'access' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('2h')
      .sign(this.jwtSecret);

    const refreshToken = await new SignJWT({ typ: 'refresh' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(this.jwtSecret);

    return { token, refreshToken };
  }

  async signup(input: { email: string; password: string; name: string }): Promise<AuthResponse> {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();

    if (this.mode === 'supabase') {
      const authClient = this.supabaseAnon ?? this.supabaseAdmin!;
      const { data, error } = await authClient.auth.signUp({
        email,
        password: input.password,
        options: { data: { name } },
      });

      if (error || !data.user) {
        const msg = error?.message ?? 'Signup failed';
        const status = /already registered|exists/i.test(msg) ? 409 : 400;
        throw new AppError(status, msg, 'SIGNUP_FAILED');
      }

      const profile = await this.ensureProfile(data.user.id, email, name);
      if (data.session?.access_token) {
        return {
          token: data.session.access_token,
          refreshToken: data.session.refresh_token,
          user: profile,
        };
      }

      // If Supabase requires email confirmation and no session was returned, inform cleanly
      throw new AppError(
        202,
        'Account created. Please verify your email before signing in.',
        'EMAIL_VERIFICATION_REQUIRED',
      );
    }

    // Local dev/test PostgreSQL + scrypt + JWT auth
    const existing = await this.db.query<{ user_id: string }>(
      'SELECT user_id FROM public.local_dev_credentials WHERE email = $1',
      [email],
    );
    if (existing.rows.length > 0) {
      throw new AppError(409, 'Email is already registered', 'EMAIL_EXISTS');
    }

    const passwordHash = hashPasswordScrypt(input.password);
    const userId = crypto.randomUUID();
    const initialRole: UserRole = this.config.adminBootstrapEmails.has(email) ? 'admin' : 'fan';

    const user = await this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO auth.users (id, email, raw_user_meta_data)
         VALUES ($1, $2, $3::jsonb)`,
        [userId, email, JSON.stringify({ name })],
      );
      await tx.query(
        `INSERT INTO public.local_dev_credentials (user_id, email, password_hash)
         VALUES ($1, $2, $3)`,
        [userId, email, passwordHash],
      );
      // Trigger may have inserted profile already with 'fan'; upsert cleanly
      const pRes = await tx.query<ProfileRow>(
        `INSERT INTO public.profiles (id, name, email, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role
         RETURNING id, name, email, role, avatar_url`,
        [userId, name, email, initialRole],
      );
      return this.mapProfile(pRes.rows[0]!);
    });

    const tokens = await this.issueLocalJwt(user);
    return { token: tokens.token, refreshToken: tokens.refreshToken, user };
  }

  async login(input: { email: string; password: string }): Promise<AuthResponse> {
    const email = input.email.trim().toLowerCase();

    if (this.mode === 'supabase') {
      const authClient = this.supabaseAnon ?? this.supabaseAdmin!;
      const { data, error } = await authClient.auth.signInWithPassword({
        email,
        password: input.password,
      });
      if (error || !data.session || !data.user) {
        throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
      }
      const fallbackName =
        typeof data.user.user_metadata?.name === 'string'
          ? data.user.user_metadata.name
          : email.split('@')[0]!;
      const profile = await this.ensureProfile(data.user.id, email, fallbackName);
      return {
        token: data.session.access_token,
        refreshToken: data.session.refresh_token,
        user: profile,
      };
    }

    const res = await this.db.query<{
      user_id: string;
      password_hash: string;
      name: string;
      email: string;
      role: UserRole;
      avatar_url: string | null;
    }>(
      `SELECT c.user_id, c.password_hash, p.name, p.email, p.role, p.avatar_url
       FROM public.local_dev_credentials c
       JOIN public.profiles p ON p.id = c.user_id
       WHERE c.email = $1`,
      [email],
    );
    const row = res.rows[0];
    if (!row || !verifyPasswordScrypt(input.password, row.password_hash)) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }
    const user: AuthUser = {
      id: row.user_id,
      name: row.name,
      email: row.email,
      role: row.role,
      avatarUrl: row.avatar_url,
    };
    const tokens = await this.issueLocalJwt(user);
    return { token: tokens.token, refreshToken: tokens.refreshToken, user };
  }

  async refresh(refreshToken: string): Promise<AuthResponse> {
    if (this.mode === 'supabase') {
      const authClient = this.supabaseAnon ?? this.supabaseAdmin!;
      const { data, error } = await authClient.auth.refreshSession({
        refresh_token: refreshToken,
      });
      if (error || !data.session || !data.user) {
        throw new AppError(401, 'Invalid or expired refresh token', 'INVALID_REFRESH');
      }
      const profile = await this.ensureProfile(
        data.user.id,
        data.user.email ?? '',
        String(data.user.user_metadata?.name ?? 'Fan'),
      );
      return {
        token: data.session.access_token,
        refreshToken: data.session.refresh_token,
        user: profile,
      };
    }

    try {
      const { payload } = await jwtVerify(refreshToken, this.jwtSecret, {
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (payload.typ !== 'refresh' || !payload.sub) {
        throw new AppError(401, 'Invalid refresh token', 'INVALID_REFRESH');
      }
      const profileRes = await this.db.query<ProfileRow>(
        'SELECT id, name, email, role, avatar_url FROM public.profiles WHERE id = $1',
        [payload.sub],
      );
      const profile = profileRes.rows[0];
      if (!profile) {
        throw new AppError(401, 'User no longer exists', 'USER_NOT_FOUND');
      }
      const user = this.mapProfile(profile);
      const tokens = await this.issueLocalJwt(user);
      return { token: tokens.token, refreshToken: tokens.refreshToken, user };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(401, 'Invalid or expired refresh token', 'INVALID_REFRESH');
    }
  }

  async logout(accessToken?: string): Promise<void> {
    if (this.mode === 'supabase' && this.supabaseAdmin && accessToken) {
      try {
        await this.supabaseAdmin.auth.admin.signOut(accessToken, 'local');
      } catch {
        // Logout should remain idempotent
      }
    }
  }

  async verifyAccessToken(token: string): Promise<AuthUser> {
    if (this.mode === 'supabase') {
      const verifier = this.supabaseAdmin ?? this.supabaseAnon!;
      const { data, error } = await verifier.auth.getUser(token);
      if (error || !data.user) {
        throw new AppError(401, 'Invalid or expired access token', 'INVALID_TOKEN');
      }
      const profileRes = await this.db.query<ProfileRow>(
        'SELECT id, name, email, role, avatar_url FROM public.profiles WHERE id = $1',
        [data.user.id],
      );
      if (profileRes.rows[0]) {
        return this.mapProfile(profileRes.rows[0]);
      }
      return this.ensureProfile(
        data.user.id,
        data.user.email ?? '',
        String(data.user.user_metadata?.name ?? 'Fan'),
      );
    }

    try {
      const { payload } = await jwtVerify(token, this.jwtSecret, {
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (payload.typ !== 'access' || !payload.sub) {
        throw new AppError(401, 'Invalid access token', 'INVALID_TOKEN');
      }
      const profileRes = await this.db.query<ProfileRow>(
        'SELECT id, name, email, role, avatar_url FROM public.profiles WHERE id = $1',
        [payload.sub],
      );
      if (!profileRes.rows[0]) {
        throw new AppError(401, 'Account not found', 'INVALID_TOKEN');
      }
      return this.mapProfile(profileRes.rows[0]);
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(401, 'Invalid or expired access token', 'INVALID_TOKEN');
    }
  }
}
