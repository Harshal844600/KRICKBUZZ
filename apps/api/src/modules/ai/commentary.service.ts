import type { BallEvent, CommentaryStatus } from '@krikbuzz/shared';
import type { DatabaseClient } from '../../db/client.js';
import type { RedisBusService } from '../../redis/client.js';
import type { LlmService } from './providers/llm-provider.js';
import { logger } from '../../config/logger.js';
import { metrics } from '../../config/metrics.js';

export interface CommentaryJobInput {
  ballId: string;
  event: BallEvent;
  battingTeamName: string;
  bowlingTeamName: string;
}

function buildFactualFallbackLine(job: CommentaryJobInput): string {
  const e = job.event;
  const batter = e.batterName ?? 'The batter';
  const bowler = e.bowlerName ?? 'the bowler';
  const overLabel = `${e.over}.${e.ball}`;
  const scoreSuffix = e.score ? ` (${e.score.runs}/${e.score.wickets})` : '';

  if (e.wicket) {
    const dismissal = (e.wicketType ?? 'out').replace('_', ' ');
    return `${overLabel} ${bowler} strikes! ${e.dismissedPlayerName ?? batter} is dismissed (${dismissal})${scoreSuffix}.`;
  }
  if (e.extraType === 'wide') {
    return `${overLabel} ${bowler} bowls a wide (+${e.extras} extra${e.extras > 1 ? 's' : ''})${scoreSuffix}.`;
  }
  if (e.extraType === 'noball') {
    const hit = e.batterRuns > 0 ? ` and ${batter} scores ${e.batterRuns}` : '';
    return `${overLabel} No-ball from ${bowler}${hit}${scoreSuffix}.`;
  }
  if (e.extraType === 'bye' || e.extraType === 'legbye') {
    const label = e.extraType === 'bye' ? 'bye' : 'leg bye';
    return `${overLabel} ${e.extras} ${label}${e.extras > 1 ? 's' : ''} taken off ${bowler}${scoreSuffix}.`;
  }
  if (e.batterRuns === 6) {
    return `${overLabel} SIX! ${batter} clears the ropes off ${bowler}${scoreSuffix}.`;
  }
  if (e.batterRuns === 4) {
    return `${overLabel} FOUR! ${batter} finds the boundary off ${bowler}${scoreSuffix}.`;
  }
  if (e.batterRuns === 0) {
    return `${overLabel} Dot ball. ${bowler} keeps ${batter} quiet${scoreSuffix}.`;
  }
  return `${overLabel} ${batter} takes ${e.batterRuns} run${e.batterRuns > 1 ? 's' : ''} off ${bowler}${scoreSuffix}.`;
}

/**
 * Asynchronous, durable ball commentary engine.
 * Flow: Persist pending -> queue -> generate with timeout/cooldown/retry -> persist -> WS broadcast.
 * Includes startup + periodic DB recovery sweep so restarts never orphan 'pending' or missing rows.
 */
export class CommentaryService {
  private queue: CommentaryJobInput[] = [];
  private processing = false;
  private closed = false;
  private lastLlmCallAt = 0;
  private recoveryTimer: NodeJS.Timeout | null = null;
  private readonly maxQueueSize = 200;
  private readonly minLlmGapMs = 7500; // Protects free-tier RPM so Ask AI & moderation stay responsive

  constructor(
    private readonly db: DatabaseClient,
    private readonly redis: RedisBusService,
    private readonly llm: LlmService,
  ) {}

  getQueueDepth(): number {
    return this.queue.length;
  }

  enqueue(job: CommentaryJobInput): void {
    if (this.closed) return;
    if (this.queue.some((q) => q.ballId === job.ballId)) return;
    if (this.queue.length >= this.maxQueueSize) {
      logger.warn('Commentary queue at capacity; dropping oldest pending job', {
        scope: 'ai-commentary',
      });
      this.queue.shift();
    }
    this.queue.push(job);
    void this.drain();
  }

  startRecoverySweep(intervalMs = 60_000): void {
    if (this.recoveryTimer || this.closed) return;
    void this.recoverPendingJobs().catch((err) => {
      logger.warn('Initial commentary recovery sweep failed', {
        scope: 'ai-commentary',
        error: err instanceof Error ? err.message : String(err),
      });
    });
    this.recoveryTimer = setInterval(() => {
      void this.recoverPendingJobs().catch((err) => {
        logger.warn('Periodic commentary recovery sweep failed', {
          scope: 'ai-commentary',
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }, intervalMs);
    this.recoveryTimer.unref?.();
  }

  stopRecoverySweep(): void {
    if (this.recoveryTimer) {
      clearInterval(this.recoveryTimer);
      this.recoveryTimer = null;
    }
  }

  /**
   * Scans PostgreSQL for recent deliveries with no commentary row OR stuck in 'pending'
   * and finalizes them idempotently with zero duplicate rows.
   */
  async recoverPendingJobs(limit = 40): Promise<number> {
    if (this.closed) return 0;
    const staleThreshold = new Date(Date.now() - 15_000).toISOString();
    const res = await this.db.query<{
      ball_id: string;
      match_id: string;
      cycle: number;
      seq: number;
      innings_number: number;
      over_number: number;
      ball_number: number;
      batter_runs: number;
      extras: number;
      extra_type: BallEvent['extraType'];
      total_runs: number;
      wicket: boolean;
      wicket_type: BallEvent['wicketType'];
      legal_delivery: boolean;
      ts: Date | string;
      batter_name: string | null;
      bowler_name: string | null;
      dismissed_name: string | null;
      batting_team_name: string | null;
      bowling_team_name: string | null;
      comm_status: CommentaryStatus | null;
    }>(
      `SELECT
         b.id AS ball_id,
         b.match_id,
         b.cycle,
         b.seq,
         b.innings_number,
         b.over_number,
         b.ball_number,
         b.batter_runs,
         b.extras,
         b.extra_type,
         b.total_runs,
         b.wicket,
         b.wicket_type,
         b.legal_delivery,
         b.timestamp AS ts,
         pb.name AS batter_name,
         pw.name AS bowler_name,
         pd.name AS dismissed_name,
         ta.name AS batting_team_name,
         tb.name AS bowling_team_name,
         c.generation_status AS comm_status
       FROM public.balls b
       LEFT JOIN public.ai_commentary c ON c.ball_id = b.id
       LEFT JOIN public.players pb ON pb.id = b.batter_id
       LEFT JOIN public.players pw ON pw.id = b.bowler_id
       LEFT JOIN public.players pd ON pd.id = b.dismissed_player_id
       LEFT JOIN public.innings i ON i.id = b.innings_id
       LEFT JOIN public.teams ta ON ta.id = i.batting_team_id
       LEFT JOIN public.teams tb ON tb.id = i.bowling_team_id
       WHERE c.id IS NULL
          OR (c.generation_status = 'pending' AND c.created_at < $1::timestamptz)
       ORDER BY b.seq ASC
       LIMIT $2`,
      [staleThreshold, limit],
    );

    let recovered = 0;
    for (const row of res.rows) {
      const event: BallEvent = {
        type: 'ball',
        matchId: row.match_id,
        cycle: Number(row.cycle),
        seq: Number(row.seq),
        innings: Number(row.innings_number),
        over: Number(row.over_number),
        ball: Number(row.ball_number),
        batterRuns: Number(row.batter_runs),
        totalRuns: Number(row.total_runs),
        wicket: Boolean(row.wicket),
        extras: Number(row.extras),
        legal: Boolean(row.legal_delivery),
        extraType: row.extra_type ?? null,
        wicketType: row.wicket_type ?? null,
        batterName: row.batter_name ?? 'Batter',
        bowlerName: row.bowler_name ?? 'Bowler',
        dismissedPlayerName: row.dismissed_name ?? null,
        timestamp: row.ts instanceof Date ? row.ts.toISOString() : String(row.ts),
      };
      const job: CommentaryJobInput = {
        ballId: row.ball_id,
        event,
        battingTeamName: row.batting_team_name ?? 'Batting Team',
        bowlingTeamName: row.bowling_team_name ?? 'Bowling Team',
      };
      await this.processJob(job, row.comm_status === 'pending');
      recovered += 1;
    }

    if (recovered > 0) {
      metrics.commentaryRecoveryTotal.inc({}, recovered);
      logger.info('Recovered missing or stale pending commentary rows', {
        scope: 'ai-commentary',
        recovered,
      });
    }
    return recovered;
  }

  private async drain(): Promise<void> {
    if (this.processing || this.closed) return;
    this.processing = true;
    try {
      while (this.queue.length > 0 && !this.closed) {
        const job = this.queue.shift()!;
        await this.processJob(job, false).catch((err) => {
          logger.error('Commentary job failed', {
            scope: 'ai-commentary',
            seq: job.event.seq,
            error: err,
          });
        });
      }
    } finally {
      this.processing = false;
    }
  }

  private async processJob(job: CommentaryJobInput, allowPendingTakeover: boolean): Promise<void> {
    const e = job.event;
    if (!allowPendingTakeover) {
      // 1. Insert pending placeholder (unique on ball_id and (match_id, seq) prevents duplicates!)
      const inserted = await this.db.query<{ id: string }>(
        `INSERT INTO public.ai_commentary (ball_id, match_id, cycle, seq, commentary, generation_status, attempts)
         VALUES ($1, $2, $3, $4, '', 'pending', 0)
         ON CONFLICT (ball_id) DO NOTHING
         RETURNING id`,
        [job.ballId, e.matchId, e.cycle, e.seq],
      );
      if (inserted.rows.length === 0) {
        return; // Already queued or generated
      }
    }

    let finalText = buildFactualFallbackLine(job);
    let status: CommentaryStatus = 'unavailable';
    let provider: string | null = null;
    let attempts = 0;
    let errorMessage: string | null = null;

    const isBigMoment =
      e.wicket || e.batterRuns >= 4 || e.extraType === 'noball' || e.seq % 4 === 0;
    const withinBudget = Date.now() - this.lastLlmCallAt >= this.minLlmGapMs;

    if (this.llm.hasLiveProvider() && isBigMoment && withinBudget) {
      this.lastLlmCallAt = Date.now();
      const factSheet = {
        over: `${e.over}.${e.ball}`,
        battingTeam: job.battingTeamName,
        bowlingTeam: job.bowlingTeamName,
        batter: e.batterName,
        bowler: e.bowlerName,
        batterRuns: e.batterRuns,
        extras: e.extras,
        extraType: e.extraType ?? 'none',
        totalRunsOnBall: e.totalRuns,
        wicket: e.wicket,
        wicketType: e.wicketType ?? 'none',
        dismissedPlayer: e.dismissedPlayerName ?? null,
        scoreAfterBall: e.score ? `${e.score.runs}/${e.score.wickets} (${e.score.overs} ov)` : 'unknown',
      };

      const maxRetries = 2;
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        attempts = attempt;
        const res = await this.llm.generate({
          task: 'commentary',
          systemPrompt: [
            'You are a crisp, energetic cricket commentator.',
            'Write EXACTLY ONE sentence (max 24 words) describing ONLY the verified delivery facts provided.',
            'NEVER invent players, fielding positions not implied, stats, milestones, or events not in the JSON.',
            'No emojis, no quotes around output.',
          ].join(' '),
          userPrompt: `Verified delivery data: ${JSON.stringify(factSheet)}`,
          temperature: 0.4,
          maxTokens: 320,
          timeoutMs: 6500,
        });

        if (res) {
          const cleaned = res.text.replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').trim();
          if (cleaned.length >= 10 && cleaned.length <= 240) {
            finalText = cleaned;
            status = 'generated';
            provider = res.provider;
            errorMessage = null;
            break;
          }
        }
        errorMessage = 'AI commentary provider returned no valid output';
        // Avoid retrying immediately if provider entered cooldown
        const anyHealthy = this.llm.getProviderHealth().some((p) => !p.coolingDown);
        if (!anyHealthy) break;
        if (attempt < maxRetries) {
          const backoffMs = 250 * 2 ** (attempt - 1) + Math.random() * 200;
          await new Promise((r) => setTimeout(r, backoffMs));
        }
      }
    } else if (this.llm.hasLiveProvider()) {
      errorMessage = 'Paced for AI quota; showing verified play-by-play';
    } else {
      errorMessage = 'No AI provider API key configured; showing verified play-by-play';
    }

    await this.db.query(
      `UPDATE public.ai_commentary
       SET commentary = $1, generation_status = $2, provider = $3, attempts = $4, error_message = $5
       WHERE ball_id = $6`,
      [finalText, status, provider, attempts, errorMessage, job.ballId],
    );

    await this.redis.publishMatchEvent(e.matchId, {
      type: 'commentary',
      matchId: e.matchId,
      ballId: job.ballId,
      seq: e.seq,
      cycle: e.cycle,
      commentary: finalText,
      status,
      provider,
      timestamp: new Date().toISOString(),
    });
  }

  shutdown(): void {
    this.closed = true;
    this.stopRecoverySweep();
    this.queue = [];
  }
}
