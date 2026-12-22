import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadConfig } from '../config/env.js';
import { logger } from '../config/logger.js';

const { Client } = pg;

async function runMigrations(): Promise<void> {
  const config = loadConfig();
  if (!config.directUrl) {
    throw new Error('DIRECT_URL or DATABASE_URL is required to run migrations.');
  }

  const client = new Client({
    connectionString: config.directUrl,
    ssl: config.databaseSsl ? { rejectUnauthorized: false } : false,
  });

  await client.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const thisDir = path.dirname(fileURLToPath(import.meta.url));
    const migrationsDir = path.resolve(thisDir, '../../../../infrastructure/migrations');
    const files = (await fs.readdir(migrationsDir))
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const existing = await client.query(
        'SELECT 1 FROM public.schema_migrations WHERE filename = $1',
        [file],
      );
      if (existing.rowCount && existing.rowCount > 0) {
        logger.info('Skipping already applied migration', { scope: 'migrate', file });
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf-8');
      logger.info('Applying migration', { scope: 'migrate', file });
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO public.schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
        logger.info('Applied migration successfully', { scope: 'migrate', file });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    await client.end();
  }
}

runMigrations().catch((err) => {
  logger.error('Migration failed', { scope: 'migrate', error: err });
  process.exit(1);
});
