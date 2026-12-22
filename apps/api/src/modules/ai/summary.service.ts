import type { InningsScoreboard, InningsSummaryData } from '@krikbuzz/shared';
import type { DatabaseClient } from '../../db/client.js';
import type { RedisBusService } from '../../redis/client.js';
import type { LlmService } from './providers/llm-provider.js';
import { logger } from '../../config/logger.js';

/**
 * Generates and persists verified innings summaries asynchronously after an innings completes.
 */
export class InningsSummaryService {
  constructor(
    private readonly db: DatabaseClient,
    private readonly redis: RedisBusService,
    private readonly llm: LlmService,
  ) {}

  scheduleSummary(
    matchId: string,
    cycle: number,
    innings: InningsScoreboard,
  ): void {
    void this.generateAndPersist(matchId, cycle, innings).catch((err) => {
      logger.error('Failed to generate innings summary', {
        scope: 'ai-summary',
        matchId,
        cycle,
        innings: innings.inningsNumber,
        error: err,
      });
    });
  }

  async generateAndPersist(
    matchId: string,
    cycle: number,
    inn: InningsScoreboard,
  ): Promise<InningsSummaryData> {
    const topBatter = [...inn.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] ?? null;
    const bestBowler =
      [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0] ?? null;
    const keyOver =
      [...inn.oversBreakdown].sort((a, b) => b.runs + b.wickets * 6 - (a.runs + a.wickets * 6))[0] ??
      null;

    const scoreText = `${inn.runs}/${inn.wickets} (${inn.overs} ov, RR ${inn.runRate})`;
    const highlights: string[] = [];
    if (topBatter) {
      highlights.push(
        `${topBatter.name} top-scored with ${topBatter.runs} off ${topBatter.balls} balls (SR ${topBatter.strikeRate}).`,
      );
    }
    if (bestBowler) {
      highlights.push(
        `${bestBowler.name} returned figures of ${bestBowler.wickets}/${bestBowler.runs} in ${bestBowler.overs} overs.`,
      );
    }
    if (keyOver) {
      highlights.push(
        `Over ${keyOver.overNumber} swung momentum with ${keyOver.runs} runs and ${keyOver.wickets} wicket${keyOver.wickets === 1 ? '' : 's'}.`,
      );
    }

    let summaryText = `${inn.battingTeamName} posted ${scoreText} in innings ${inn.inningsNumber}. ${highlights.join(' ')}`.trim();
    let provider = 'grounded-db';

    if (this.llm.hasLiveProvider()) {
      const res = await this.llm.generate({
        task: 'summary',
        systemPrompt: [
          'Summarize a completed cricket innings in 2 concise sentences using ONLY the verified stats provided.',
          'Do not invent any additional scores, events, or players.',
        ].join(' '),
        userPrompt: JSON.stringify({
          team: inn.battingTeamName,
          innings: inn.inningsNumber,
          scoreText,
          topBatter,
          bestBowler,
          keyOver,
          highlights,
        }),
        temperature: 0.25,
        maxTokens: 320,
      });
      if (res) {
        summaryText = res.text.trim();
        provider = res.provider;
      }
    }

    const saved = await this.db.query<{ id: string; created_at: Date | string }>(
      `INSERT INTO public.match_summaries
         (match_id, cycle, innings_number, batting_team_name, score_text, highlights, top_batter, best_bowler, key_over, summary, provider)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10, $11)
       ON CONFLICT (match_id, cycle, innings_number) DO UPDATE SET
         summary = EXCLUDED.summary,
         highlights = EXCLUDED.highlights,
         provider = EXCLUDED.provider
       RETURNING id, created_at`,
      [
        matchId,
        cycle,
        inn.inningsNumber,
        inn.battingTeamName,
        scoreText,
        JSON.stringify(highlights),
        topBatter ? JSON.stringify({ name: topBatter.name, runs: topBatter.runs, balls: topBatter.balls }) : null,
        bestBowler
          ? JSON.stringify({
              name: bestBowler.name,
              wickets: bestBowler.wickets,
              runs: bestBowler.runs,
              overs: bestBowler.overs,
            })
          : null,
        keyOver
          ? JSON.stringify({ overNumber: keyOver.overNumber, runs: keyOver.runs, wickets: keyOver.wickets })
          : null,
        summaryText,
        provider,
      ],
    );

    const data: InningsSummaryData = {
      id: saved.rows[0]?.id,
      matchId,
      cycle,
      inningsNumber: inn.inningsNumber,
      battingTeamName: inn.battingTeamName,
      scoreText,
      highlights,
      topBatter: topBatter ? { name: topBatter.name, runs: topBatter.runs, balls: topBatter.balls } : null,
      bestBowler: bestBowler
        ? {
            name: bestBowler.name,
            wickets: bestBowler.wickets,
            runs: bestBowler.runs,
            overs: bestBowler.overs,
          }
        : null,
      keyOver: keyOver
        ? { overNumber: keyOver.overNumber, runs: keyOver.runs, wickets: keyOver.wickets }
        : null,
      summary: summaryText,
      provider,
      createdAt:
        saved.rows[0]?.created_at instanceof Date
          ? saved.rows[0].created_at.toISOString()
          : new Date().toISOString(),
    };

    await this.redis.publishMatchEvent(matchId, {
      type: 'innings_summary',
      matchId,
      cycle,
      innings: inn.inningsNumber,
      summary: data,
      timestamp: new Date().toISOString(),
    });

    return data;
  }
}
