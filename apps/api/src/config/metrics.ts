/**
 * Zero-dependency Prometheus metrics registry (text exposition format 0.0.4)
 * plus optional lightweight Sentry error reporting hook (activated only when SENTRY_DSN is set).
 */

const HTTP_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];
const BALL_MS_BUCKETS = [5, 10, 25, 50, 100, 250, 500, 1000];

function escapeLabel(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/"/g, '\\"');
}

function labelsKey(labels: Record<string, string>): string {
  return Object.entries(labels)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}="${escapeLabel(v)}"`)
    .join(',');
}

class CounterMetric {
  private values = new Map<string, number>();

  constructor(
    private readonly name: string,
    private readonly help: string,
  ) {}

  inc(labels: Record<string, string> = {}, by = 1): void {
    const key = labelsKey(labels);
    this.values.set(key, (this.values.get(key) ?? 0) + by);
  }

  render(): string {
    const lines = [`# HELP ${this.name} ${this.help}`, `# TYPE ${this.name} counter`];
    for (const [k, v] of this.values.entries()) {
      lines.push(k ? `${this.name}{${k}} ${v}` : `${this.name} ${v}`);
    }
    return lines.join('\n');
  }
}

class HistogramMetric {
  private buckets: number[];
  private counts = new Map<string, number[]>();
  private sums = new Map<string, number>();
  private totals = new Map<string, number>();

  constructor(
    private readonly name: string,
    private readonly help: string,
    buckets: number[],
  ) {
    this.buckets = [...buckets].sort((a, b) => a - b);
  }

  observe(value: number, labels: Record<string, string> = {}): void {
    const key = labelsKey(labels);
    let arr = this.counts.get(key);
    if (!arr) {
      arr = new Array(this.buckets.length).fill(0);
      this.counts.set(key, arr);
    }
    for (let i = 0; i < this.buckets.length; i++) {
      if (value <= this.buckets[i]!) {
        arr[i] = arr[i]! + 1;
      }
    }
    this.sums.set(key, (this.sums.get(key) ?? 0) + value);
    this.totals.set(key, (this.totals.get(key) ?? 0) + 1);
  }

  render(): string {
    const lines = [`# HELP ${this.name} ${this.help}`, `# TYPE ${this.name} histogram`];
    for (const [k, arr] of this.counts.entries()) {
      const prefix = k ? `${k},` : '';
      for (let i = 0; i < this.buckets.length; i++) {
        lines.push(`${this.name}_bucket{${prefix}le="${this.buckets[i]}"} ${arr[i]}`);
      }
      const total = this.totals.get(k) ?? 0;
      const sum = this.sums.get(k) ?? 0;
      lines.push(`${this.name}_bucket{${prefix}le="+Inf"} ${total}`);
      lines.push(k ? `${this.name}_sum{${k}} ${sum.toFixed(6)}` : `${this.name}_sum ${sum.toFixed(6)}`);
      lines.push(k ? `${this.name}_count{${k}} ${total}` : `${this.name}_count ${total}`);
    }
    return lines.join('\n');
  }
}

export class MetricsRegistry {
  readonly httpRequestsTotal = new CounterMetric(
    'krikbuzz_http_requests_total',
    'Total HTTP requests handled by route and status code.',
  );
  readonly httpDurationSeconds = new HistogramMetric(
    'krikbuzz_http_request_duration_seconds',
    'HTTP request latency in seconds.',
    HTTP_BUCKETS,
  );
  readonly wsConnectionsTotal = new CounterMetric(
    'krikbuzz_ws_connections_total',
    'Total accepted WebSocket connections.',
  );
  readonly wsConnectionsRejectedTotal = new CounterMetric(
    'krikbuzz_ws_connections_rejected_total',
    'Total rejected WebSocket connections by reason.',
  );
  readonly ballsPublishedTotal = new CounterMetric(
    'krikbuzz_balls_published_total',
    'Total persisted cricket deliveries published to real-time subscribers.',
  );
  readonly ballPublishDurationMs = new HistogramMetric(
    'krikbuzz_ball_publish_duration_ms',
    'End-to-end delivery persist + publish latency in milliseconds.',
    BALL_MS_BUCKETS,
  );
  readonly aiRequestsTotal = new CounterMetric(
    'krikbuzz_ai_requests_total',
    'Total AI calls by task, provider, and outcome.',
  );
  readonly moderationTotal = new CounterMetric(
    'krikbuzz_moderation_total',
    'Total chat moderation decisions by outcome.',
  );
  readonly rateLimitHitsTotal = new CounterMetric(
    'krikbuzz_rate_limit_hits_total',
    'Total HTTP 429 rate-limit hits by scope.',
  );
  readonly liveFeedCacheTotal = new CounterMetric(
    'krikbuzz_live_feed_cache_total',
    'Live cricket feed cache outcomes.',
  );
  readonly commentaryRecoveryTotal = new CounterMetric(
    'krikbuzz_commentary_recovery_total',
    'Deliveries re-queued by the durable commentary recovery sweep.',
  );

  renderPrometheus(gauges: {
    uptimeSeconds: number;
    wsActiveConnections: number;
    commentaryQueueDepth: number;
    redisConnected: boolean;
  }): string {
    const mem = process.memoryUsage();
    const sections = [
      this.httpRequestsTotal.render(),
      this.httpDurationSeconds.render(),
      this.wsConnectionsTotal.render(),
      this.wsConnectionsRejectedTotal.render(),
      this.ballsPublishedTotal.render(),
      this.ballPublishDurationMs.render(),
      this.aiRequestsTotal.render(),
      this.moderationTotal.render(),
      this.rateLimitHitsTotal.render(),
      this.liveFeedCacheTotal.render(),
      this.commentaryRecoveryTotal.render(),
      [
        '# HELP krikbuzz_ws_connections_active Current active WebSocket client connections.',
        '# TYPE krikbuzz_ws_connections_active gauge',
        `krikbuzz_ws_connections_active ${gauges.wsActiveConnections}`,
        '# HELP krikbuzz_commentary_queue_depth Current pending asynchronous commentary jobs in memory.',
        '# TYPE krikbuzz_commentary_queue_depth gauge',
        `krikbuzz_commentary_queue_depth ${gauges.commentaryQueueDepth}`,
        '# HELP krikbuzz_redis_connected Whether Redis backend is currently healthy (1 or 0).',
        '# TYPE krikbuzz_redis_connected gauge',
        `krikbuzz_redis_connected ${gauges.redisConnected ? 1 : 0}`,
        '# HELP krikbuzz_process_uptime_seconds Process uptime in seconds.',
        '# TYPE krikbuzz_process_uptime_seconds gauge',
        `krikbuzz_process_uptime_seconds ${gauges.uptimeSeconds}`,
        '# HELP krikbuzz_nodejs_memory_rss_bytes Resident set size in bytes.',
        '# TYPE krikbuzz_nodejs_memory_rss_bytes gauge',
        `krikbuzz_nodejs_memory_rss_bytes ${mem.rss}`,
        '# HELP krikbuzz_nodejs_memory_heap_used_bytes V8 heap used in bytes.',
        '# TYPE krikbuzz_nodejs_memory_heap_used_bytes gauge',
        `krikbuzz_nodejs_memory_heap_used_bytes ${mem.heapUsed}`,
      ].join('\n'),
    ];
    return `${sections.join('\n\n')}\n`;
  }
}

export const metrics = new MetricsRegistry();

let sentryDsn: string | null = null;
let lastSentryReportMs = 0;

export function configureSentry(dsn: string): void {
  sentryDsn = dsn.trim() || null;
}

export function isSentryConfigured(): boolean {
  return Boolean(sentryDsn);
}

/**
 * Sends uncaught 5xx exceptions to Sentry's HTTP Store endpoint when SENTRY_DSN is configured.
 * Strictly non-blocking, rate-limited (max 1 event/sec), and never throws.
 */
export function reportErrorToSentry(err: unknown, context: Record<string, unknown> = {}): void {
  if (!sentryDsn) return;
  const now = Date.now();
  if (now - lastSentryReportMs < 1000) return;
  lastSentryReportMs = now;

  try {
    const parsed = new URL(sentryDsn);
    const projectId = parsed.pathname.replace(/^\/+/, '');
    const publicKey = parsed.username;
    if (!projectId || !publicKey) return;
    const storeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/store/`;
    const message = err instanceof Error ? err.message : String(err);
    const name = err instanceof Error ? err.name : 'Error';
    const body = JSON.stringify({
      event_id: crypto.randomUUID().replace(/-/g, ''),
      timestamp: new Date().toISOString(),
      platform: 'node',
      level: 'error',
      logger: 'krikbuzz-api',
      exception: {
        values: [
          {
            type: name,
            value: message,
            stacktrace: err instanceof Error && err.stack
              ? { frames: [{ filename: 'server', function: err.stack.slice(0, 600) }] }
              : undefined,
          },
        ],
      },
      extra: context,
    });
    void fetch(storeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=krikbuzz-live/1.0, sentry_key=${publicKey}`,
      },
      body,
      signal: AbortSignal.timeout(3000),
    }).catch(() => {
      // Never propagate telemetry errors into app paths
    });
  } catch {
    // Ignore malformed DSN cleanly
  }
}
