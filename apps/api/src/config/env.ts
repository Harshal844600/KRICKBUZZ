import 'dotenv/config';
import { z } from 'zod';
import crypto from 'node:crypto';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),

  // Supabase
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional().default(''),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().optional().default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_PUBLISHABLE_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),

  // Database
  DATABASE_URL: z.string().optional().default(''),
  DIRECT_URL: z.string().optional().default(''),
  DATABASE_SSL: z
    .enum(['true', 'false'])
    .optional()
    .default('true')
    .transform((v) => v === 'true'),

  // Redis
  REDIS_URL: z.string().optional().default(''),
  UPSTASH_REDIS_REST_URL: z.string().optional().default(''),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional().default(''),

  // AI
  AI_PROVIDER: z.enum(['gemini', 'groq', 'openrouter', 'auto', 'none']).default('auto'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.0-flash'),
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_MODEL: z.string().default('openai/gpt-oss-20b'),
  OPENROUTER_API_KEY: z.string().optional().default(''),
  OPENROUTER_MODEL: z.string().default('meta-llama/llama-3.1-8b-instruct:free'),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(8000),

  // Real Live Cricket Data API (CricketData.org / CricAPI)
  CRICKETDATA_API_KEY: z.string().optional().default(''),
  SHOW_ONLY_REAL_MATCHES: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),

  // CORS
  CORS_ORIGINS: z.string().default('http://localhost:3000'),

  // Observability & security hardening
  METRICS_TOKEN: z.string().optional().default(''),
  SENTRY_DSN: z.string().optional().default(''),
  WS_MAX_CONNECTIONS_PER_IP: z.coerce.number().int().min(1).max(1000).optional(),

  // Simulator
  SIMULATOR_AUTO_START: z
    .enum(['true', 'false'])
    .optional()
    .default('true')
    .transform((v) => v === 'true'),
  SIMULATOR_BALL_INTERVAL_MS: z.coerce.number().int().min(200).max(30000).default(3000),
  DEMO_MATCH_MAX_OVERS: z.coerce.number().int().min(1).max(20).default(6),

  // Local dev/test explicit fallbacks (strictly rejected in production)
  ALLOW_LOCAL_DEV_AUTH: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  LOCAL_DEV_JWT_SECRET: z.string().optional().default(''),
  ALLOW_LOCAL_PGLITE: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  LOCAL_PGLITE_DATA_DIR: z.string().optional().default(''),
  ADMIN_BOOTSTRAP_EMAILS: z.string().optional().default(''),
});

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  isProd: boolean;
  port: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  hasSupabaseAuth: boolean;
  databaseUrl: string;
  directUrl: string;
  databaseSsl: boolean;
  allowLocalPglite: boolean;
  localPgliteDataDir: string;
  redisUrl: string;
  upstashRestUrl: string;
  upstashRestToken: string;
  aiProvider: 'gemini' | 'groq' | 'openrouter' | 'auto' | 'none';
  geminiApiKey: string;
  geminiModel: string;
  groqApiKey: string;
  groqModel: string;
  openrouterApiKey: string;
  openrouterModel: string;
  aiTimeoutMs: number;
  cricketDataApiKey: string;
  showOnlyRealMatches: boolean;
  corsOrigins: string[];
  metricsToken: string;
  sentryDsn: string;
  wsMaxConnectionsPerIp: number;
  simulatorAutoStart: boolean;
  simulatorBallIntervalMs: number;
  demoMatchMaxOvers: number;
  allowLocalDevAuth: boolean;
  localDevJwtSecret: string;
  adminBootstrapEmails: Set<string>;
}

let cachedConfig: AppConfig | null = null;

export function loadConfig(overrides?: Partial<Record<string, string>>): AppConfig {
  const merged = overrides ? { ...process.env, ...overrides } : process.env;
  const parsed = envSchema.parse(merged);

  const supabaseUrl = parsed.SUPABASE_URL || parsed.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey =
    parsed.SUPABASE_ANON_KEY ||
    parsed.SUPABASE_PUBLISHABLE_KEY ||
    parsed.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    parsed.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    '';
  const supabaseServiceRoleKey = parsed.SUPABASE_SERVICE_ROLE_KEY || '';
  const isProd = parsed.NODE_ENV === 'production';

  if (isProd && parsed.ALLOW_LOCAL_DEV_AUTH) {
    throw new Error('ALLOW_LOCAL_DEV_AUTH cannot be enabled in production.');
  }
  if (isProd && parsed.ALLOW_LOCAL_PGLITE) {
    throw new Error('ALLOW_LOCAL_PGLITE cannot be enabled in production.');
  }

  const corsOrigins = parsed.CORS_ORIGINS.split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const adminBootstrapEmails = new Set(
    parsed.ADMIN_BOOTSTRAP_EMAILS.split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );

  // Ephemeral random secret for local dev/test if not explicitly supplied — never a hardcoded weak string
  const localDevJwtSecret =
    parsed.LOCAL_DEV_JWT_SECRET.length >= 16
      ? parsed.LOCAL_DEV_JWT_SECRET
      : crypto.randomBytes(32).toString('hex');

  const config: AppConfig = {
    nodeEnv: parsed.NODE_ENV,
    isProd,
    port: parsed.PORT,
    logLevel: parsed.LOG_LEVEL,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    hasSupabaseAuth: Boolean(supabaseUrl && (supabaseAnonKey || supabaseServiceRoleKey)),
    databaseUrl: parsed.DATABASE_URL,
    directUrl: parsed.DIRECT_URL || parsed.DATABASE_URL,
    databaseSsl: parsed.DATABASE_SSL,
    allowLocalPglite: parsed.ALLOW_LOCAL_PGLITE,
    localPgliteDataDir: parsed.LOCAL_PGLITE_DATA_DIR,
    redisUrl: parsed.REDIS_URL,
    upstashRestUrl: parsed.UPSTASH_REDIS_REST_URL,
    upstashRestToken: parsed.UPSTASH_REDIS_REST_TOKEN,
    aiProvider: parsed.AI_PROVIDER,
    geminiApiKey: parsed.GEMINI_API_KEY,
    geminiModel: parsed.GEMINI_MODEL,
    groqApiKey: parsed.GROQ_API_KEY,
    groqModel: parsed.GROQ_MODEL,
    openrouterApiKey: parsed.OPENROUTER_API_KEY,
    openrouterModel: parsed.OPENROUTER_MODEL,
    aiTimeoutMs: parsed.AI_REQUEST_TIMEOUT_MS,
    cricketDataApiKey: parsed.CRICKETDATA_API_KEY,
    showOnlyRealMatches: parsed.SHOW_ONLY_REAL_MATCHES,
    corsOrigins,
    metricsToken: parsed.METRICS_TOKEN,
    sentryDsn: parsed.SENTRY_DSN,
    wsMaxConnectionsPerIp: parsed.WS_MAX_CONNECTIONS_PER_IP ?? (isProd ? 25 : 100),
    simulatorAutoStart: parsed.SIMULATOR_AUTO_START,
    simulatorBallIntervalMs: parsed.SIMULATOR_BALL_INTERVAL_MS,
    demoMatchMaxOvers: parsed.DEMO_MATCH_MAX_OVERS,
    allowLocalDevAuth: parsed.ALLOW_LOCAL_DEV_AUTH,
    localDevJwtSecret,
    adminBootstrapEmails,
  };

  if (!overrides) {
    cachedConfig = config;
  }
  return config;
}

export function getConfig(): AppConfig {
  if (!cachedConfig) {
    cachedConfig = loadConfig();
  }
  return cachedConfig;
}
