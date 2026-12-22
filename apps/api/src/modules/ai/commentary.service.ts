import type { BallEvent, CommentaryStatus } from '@krikbuzz/shared';
import type { DatabaseClient } from '../../db/client.js';
import type { RedisBusService } from '../../redis/client.js';
import type { LlmService } from './providers/llm-provider.js';
import { logger } from '../../config/logger.js';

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
 * Asynchronous, non-blocking ball commentary engine.
 * Flow: Persist pending -> queue -> generate with timeout/retry -> persist -> WS broadcast.
 * Clearly distinguishes 'pending', 'generated' (LLM), and 'unavailable' (AI unavailable; factual play-by-play text).
 */
export class CommentaryService {
  private queue: CommentaryJobInput[] = [];
  private processing = false;
  private closed = false;
  private lastLlmCallAt = 0;
  private readonly maxQueueSize = 200;
  private readonly minLlmGapMs = 7500; // Protects free-tier RPM so Ask AI & moderation stay responsive

  constructor(
    private readonly db: DatabaseClient,
    private readonly redis: RedisBusService,
    private readonly llm: LlmService,
  ) {}

  enqueue(job: CommentaryJobInput): void {
    if (this.closed) return;
    if (this.queue.length >= this.maxQueueSize) {
      logger.warn('Commentary queue at capacity; dropping oldest pending job', {
        scope: 'ai-commentary',
      });
      this.queue.shift();
    }
    this.queue.push(job);
    void this.drain();
  }

  private async drain(): Promise<void> {
    if (this.processing || this.closed) return;
    this.processing = true;
    try {
      while (this.queue.length > 0 && !this.closed) {
        const job = this.queue.shift()!;
        await this.processJob(job).catch((err) => {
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

  private async processJob(job: CommentaryJobInput): Promise<void> {
    const e = job.event;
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

      const maxRetries = 1;
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        attempts = attempt;
        const res = await this.llm.generate({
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
        if (attempt < maxRetries) {
          const jitter = 200 + Math.random() * 250;
          await new Promise((r) => setTimeout(r, jitter));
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
    this.queue = [];
  }
}
