type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const REDACT_KEYS = new Set([
  'password',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
  'apikey',
  'secret',
  'service_role_key',
  'supabaseservicerolekey',
]);

function redact(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (Array.isArray(value)) {
    return value.map((v) => redact(v, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACT_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redact(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export interface ErrorRingEntry {
  timestamp: string;
  scope: string;
  message: string;
}

export class StructuredLogger {
  private minRank: number;
  private recentErrors: ErrorRingEntry[] = [];

  constructor(level: LogLevel = 'info') {
    this.minRank = LEVEL_RANK[level];
  }

  setLevel(level: LogLevel): void {
    this.minRank = LEVEL_RANK[level];
  }

  private emit(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
    const timestamp = new Date().toISOString();
    if (level === 'error') {
      this.recentErrors.unshift({
        timestamp,
        scope: typeof meta?.scope === 'string' ? meta.scope : 'api',
        message,
      });
      if (this.recentErrors.length > 50) {
        this.recentErrors.pop();
      }
    }
    if (LEVEL_RANK[level] < this.minRank) return;

    const entry = {
      timestamp,
      level,
      message,
      ...(meta ? (redact(meta) as Record<string, unknown>) : {}),
    };
    const line = JSON.stringify(entry);
    if (level === 'error') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    this.emit('debug', message, meta);
  }
  info(message: string, meta?: Record<string, unknown>): void {
    this.emit('info', message, meta);
  }
  warn(message: string, meta?: Record<string, unknown>): void {
    this.emit('warn', message, meta);
  }
  error(message: string, meta?: Record<string, unknown>): void {
    this.emit('error', message, meta);
  }

  getRecentErrors(): ErrorRingEntry[] {
    return [...this.recentErrors];
  }
}

export const logger = new StructuredLogger(
  (process.env.LOG_LEVEL as LogLevel) || 'info',
);
