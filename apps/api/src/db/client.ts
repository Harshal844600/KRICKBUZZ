import type { QueryResultRow } from 'pg';
import pg from 'pg';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppConfig } from '../config/env.js';
import { logger } from '../config/logger.js';

const { Pool } = pg;

export interface QueryResponse<T extends QueryResultRow = QueryResultRow> {
  rows: T[];
  rowCount: number;
}

export interface DbQueryable {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResponse<T>>;
}

export interface DatabaseClient extends DbQueryable {
  readonly mode: 'postgres' | 'pglite-dev';
  withTransaction<T>(fn: (tx: DbQueryable) => Promise<T>): Promise<T>;
  execRaw(sql: string): Promise<void>;
  ping(): Promise<boolean>;
  close(): Promise<void>;
}

class PgDatabaseClient implements DatabaseClient {
  readonly mode = 'postgres' as const;
  private pool: pg.Pool;

  constructor(config: AppConfig) {
    this.pool = new Pool({
      connectionString: config.databaseUrl,
      ssl: config.databaseSsl ? { rejectUnauthorized: false } : false,
      max: 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    this.pool.on('error', (err) => {
      logger.error('PostgreSQL pool error', { scope: 'db', error: err });
    });
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResponse<T>> {
    const res = await this.pool.query<T>(text, params);
    return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
  }

  async withTransaction<T>(fn: (tx: DbQueryable) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const tx: DbQueryable = {
        async query<R extends QueryResultRow = QueryResultRow>(
          text: string,
          params?: unknown[],
        ): Promise<QueryResponse<R>> {
          const res = await client.query<R>(text, params);
          return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
        },
      };
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async execRaw(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async ping(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

/**
 * Local PostgreSQL WASM adapter (PGlite) strictly for local dev/CI tests when
 * DATABASE_URL is not supplied. Runs the exact real PostgreSQL SQL migrations!
 * Blocked by env.ts in NODE_ENV=production.
 */
class PgliteDatabaseClient implements DatabaseClient {
  readonly mode = 'pglite-dev' as const;
  private db: {
    query<T>(text: string, params?: unknown[]): Promise<{ rows: T[]; affectedRows?: number }>;
    exec(sql: string): Promise<unknown>;
    close(): Promise<void>;
  };
  private txChain: Promise<unknown> = Promise.resolve();

  private constructor(db: PgliteDatabaseClient['db']) {
    this.db = db;
  }

  static async create(dataDir?: string): Promise<PgliteDatabaseClient> {
    const { PGlite } = await import('@electric-sql/pglite');
    if (dataDir) {
      await fs.mkdir(dataDir, { recursive: true });
    }
    const instance = dataDir ? new PGlite(dataDir) : new PGlite();
    await instance.waitReady;
    const client = new PgliteDatabaseClient(instance);
    await client.bootstrapMigrations();
    return client;
  }

  private async bootstrapMigrations(): Promise<void> {
    const check = await this.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'matches'
       ) AS exists`,
    );
    if (check.rows[0]?.exists) {
      return;
    }

    const thisDir = path.dirname(fileURLToPath(import.meta.url));
    const repoRoot = path.resolve(thisDir, '../../../../');
    const migrationsDir = path.join(repoRoot, 'infrastructure/migrations');

    // Minimal Supabase auth schema stub ONLY for local PGlite PostgreSQL tests/dev
    await this.execRaw(`
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE TABLE IF NOT EXISTS auth.users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT NOT NULL UNIQUE,
        raw_user_meta_data JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;
      CREATE OR REPLACE FUNCTION auth.role() RETURNS TEXT LANGUAGE sql STABLE AS $$
        SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), 'service_role');
      $$;
      -- Local-dev only scrypt credential table (never created in production Supabase)
      CREATE TABLE IF NOT EXISTS public.local_dev_credentials (
        user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const schemaSql = (
      await fs.readFile(path.join(migrationsDir, '001_initial_schema.sql'), 'utf-8')
    )
      // PGlite does not ship pgcrypto binary extension; gen_random_uuid() is built into PG13+
      .replace(/CREATE EXTENSION IF NOT EXISTS pgcrypto;/gi, '-- built-in gen_random_uuid');
    const rlsSql = await fs.readFile(path.join(migrationsDir, '002_rls_policies.sql'), 'utf-8');
    const seedSql = await fs.readFile(path.join(migrationsDir, '004_seed_demo.sql'), 'utf-8');

    await this.execRaw(schemaSql);
    await this.execRaw(rlsSql);
    await this.execRaw(seedSql);
    logger.info('Bootstrapped local PGlite PostgreSQL with repository migrations', {
      scope: 'db',
      mode: 'pglite-dev',
    });
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResponse<T>> {
    const res = await this.db.query<T>(text, params);
    return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
  }

  async withTransaction<T>(fn: (tx: DbQueryable) => Promise<T>): Promise<T> {
    // Serialize transactions on the single embedded PGlite connection to mimic row locking atomicity
    const run = async (): Promise<T> => {
      await this.db.exec('BEGIN');
      try {
        const tx: DbQueryable = {
          query: <R extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]) =>
            this.query<R>(text, params),
        };
        const result = await fn(tx);
        await this.db.exec('COMMIT');
        return result;
      } catch (err) {
        await this.db.exec('ROLLBACK');
        throw err;
      }
    };
    const next = this.txChain.then(run, run);
    this.txChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async execRaw(sql: string): Promise<void> {
    await this.db.exec(sql);
  }

  async ping(): Promise<boolean> {
    try {
      await this.db.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}

export async function createDatabaseClient(config: AppConfig): Promise<DatabaseClient> {
  if (config.databaseUrl) {
    logger.info('Connecting to PostgreSQL via DATABASE_URL', { scope: 'db' });
    return new PgDatabaseClient(config);
  }
  if (!config.isProd && config.allowLocalPglite) {
    logger.warn(
      'DATABASE_URL not set; using local embedded PostgreSQL (PGlite) for dev/test only',
      { scope: 'db' },
    );
    return PgliteDatabaseClient.create(config.localPgliteDataDir || undefined);
  }
  throw new Error(
    'DATABASE_URL is required. Configure Supabase PostgreSQL (or set ALLOW_LOCAL_PGLITE=true in non-production dev/test only).',
  );
}
