import {
  ballRecordToEvent,
  computeMatchScoreboard,
  type BallEvent,
  type BallRecord,
  type CommentaryItem,
  type InningsStatus,
  type InningsSummaryData,
  type MatchListItem,
  type MatchScoreboard,
  type MatchStatus,
  type PlayerInfo,
  type TeamInfo,
} from '@krikbuzz/shared';
import type { DatabaseClient, DbQueryable } from '../../db/client.js';
import { AppError } from '../../middleware/errors.js';

interface MatchDbRow {
  id: string;
  name: string;
  venue: string;
  format: string;
  status: MatchStatus;
  team_a_id: string;
  team_b_id: string;
  current_innings_id: string | null;
  current_cycle: number;
  max_overs: number;
  last_seq: number;
  result_text: string | null;
  started_at: Date | string | null;
  completed_at: Date | string | null;
  updated_at: Date | string;
}

interface TeamDbRow {
  id: string;
  name: string;
  short_name: string;
  primary_color: string;
  secondary_color: string;
  logo_url: string | null;
}

interface PlayerDbRow {
  id: string;
  team_id: string;
  name: string;
  role: 'batter' | 'bowler' | 'allrounder' | 'keeper';
  batting_order: number;
  is_bowler: boolean;
  avatar_url: string | null;
}

interface InningsDbRow {
  id: string;
  match_id: string;
  cycle: number;
  innings_number: number;
  batting_team_id: string;
  bowling_team_id: string;
  target_runs: number | null;
  status: InningsStatus;
}

interface BallDbRow {
  id: string;
  match_id: string;
  innings_id: string;
  cycle: number;
  innings_number: number;
  seq: number;
  over_number: number;
  ball_number: number;
  batter_id: string;
  non_striker_id: string;
  bowler_id: string;
  batter_runs: number;
  extras: number;
  extra_type: 'wide' | 'noball' | 'bye' | 'legbye' | null;
  total_runs: number;
  wicket: boolean;
  wicket_type: 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped' | 'hit_wicket' | null;
  dismissed_player_id: string | null;
  legal_delivery: boolean;
  timestamp: Date | string;
}

function toIso(v: Date | string | null | undefined): string {
  if (!v) return new Date().toISOString();
  return v instanceof Date ? v.toISOString() : new Date(v).toISOString();
}

export function mapBallRow(row: BallDbRow): BallRecord {
  return {
    id: row.id,
    matchId: row.match_id,
    inningsId: row.innings_id,
    cycle: Number(row.cycle),
    inningsNumber: Number(row.innings_number),
    seq: Number(row.seq),
    overNumber: Number(row.over_number),
    ballNumber: Number(row.ball_number),
    batterId: row.batter_id,
    nonStrikerId: row.non_striker_id,
    bowlerId: row.bowler_id,
    batterRuns: Number(row.batter_runs),
    extras: Number(row.extras),
    extraType: row.extra_type,
    totalRuns: Number(row.total_runs),
    wicket: Boolean(row.wicket),
    wicketType: row.wicket_type,
    dismissedPlayerId: row.dismissed_player_id,
    legalDelivery: Boolean(row.legal_delivery),
    timestamp: toIso(row.timestamp),
  };
}

function mapTeamRow(row: TeamDbRow): TeamInfo {
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    primaryColor: row.primary_color,
    secondaryColor: row.secondary_color,
    logoUrl: row.logo_url,
  };
}

function mapPlayerRow(row: PlayerDbRow): PlayerInfo {
  return {
    id: row.id,
    teamId: row.team_id,
    name: row.name,
    role: row.role,
    battingOrder: Number(row.batting_order),
    isBowler: Boolean(row.is_bowler),
    avatarUrl: row.avatar_url,
  };
}

export interface MatchHydratedContext {
  match: MatchDbRow;
  teamA: TeamInfo;
  teamB: TeamInfo;
  teamAPlayers: PlayerInfo[];
  teamBPlayers: PlayerInfo[];
  inningsRows: InningsDbRow[];
  balls: BallRecord[];
  playerNames: Map<string, string>;
}

export class MatchesRepository {
  constructor(private readonly db: DatabaseClient) {}

  async listMatches(): Promise<MatchListItem[]> {
    const res = await this.db.query<
      MatchDbRow & {
        ta_id: string;
        ta_name: string;
        ta_short: string;
        ta_primary: string;
        ta_secondary: string;
        ta_logo: string | null;
        tb_id: string;
        tb_name: string;
        tb_short: string;
        tb_primary: string;
        tb_secondary: string;
        tb_logo: string | null;
      }
    >(`
      SELECT
        m.*,
        ta.id AS ta_id, ta.name AS ta_name, ta.short_name AS ta_short,
        ta.primary_color AS ta_primary, ta.secondary_color AS ta_secondary, ta.logo_url AS ta_logo,
        tb.id AS tb_id, tb.name AS tb_name, tb.short_name AS tb_short,
        tb.primary_color AS tb_primary, tb.secondary_color AS tb_secondary, tb.logo_url AS tb_logo
      FROM public.matches m
      JOIN public.teams ta ON ta.id = m.team_a_id
      JOIN public.teams tb ON tb.id = m.team_b_id
      ORDER BY
        CASE m.id WHEN 'demo' THEN 0 ELSE 1 END,
        CASE m.status WHEN 'live' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END,
        m.created_at ASC
    `);

    const items: MatchListItem[] = [];
    for (const r of res.rows) {
      let summaryScore: string | null = null;
      if (r.last_seq > 0) {
        const scRes = await this.db.query<{
          innings_number: number;
          runs: string;
          wickets: string;
          legal_balls: string;
          short_name: string;
        }>(
          `SELECT
             b.innings_number,
             COALESCE(SUM(b.total_runs), 0)::text AS runs,
             COALESCE(SUM(CASE WHEN b.wicket THEN 1 ELSE 0 END), 0)::text AS wickets,
             COALESCE(SUM(CASE WHEN b.legal_delivery THEN 1 ELSE 0 END), 0)::text AS legal_balls,
             t.short_name
           FROM public.balls b
           JOIN public.innings i ON i.id = b.innings_id
           JOIN public.teams t ON t.id = i.batting_team_id
           WHERE b.match_id = $1 AND b.cycle = $2
           GROUP BY b.innings_number, t.short_name
           ORDER BY b.innings_number ASC`,
          [r.id, r.current_cycle],
        );
        if (scRes.rows.length > 0) {
          summaryScore = scRes.rows
            .map((s) => {
              const lb = Number(s.legal_balls);
              return `${s.short_name} ${s.runs}/${s.wickets} (${Math.floor(lb / 6)}.${lb % 6})`;
            })
            .join(' · ');
        }
      }

      items.push({
        id: r.id,
        name: r.name,
        venue: r.venue,
        format: r.format,
        status: r.status,
        currentCycle: Number(r.current_cycle),
        maxOvers: Number(r.max_overs),
        lastSeq: Number(r.last_seq),
        teamA: {
          id: r.ta_id,
          name: r.ta_name,
          shortName: r.ta_short,
          primaryColor: r.ta_primary,
          secondaryColor: r.ta_secondary,
          logoUrl: r.ta_logo,
        },
        teamB: {
          id: r.tb_id,
          name: r.tb_name,
          shortName: r.tb_short,
          primaryColor: r.tb_primary,
          secondaryColor: r.tb_secondary,
          logoUrl: r.tb_logo,
        },
        summaryScore,
        resultText: r.result_text,
        startedAt: r.started_at ? toIso(r.started_at) : null,
        completedAt: r.completed_at ? toIso(r.completed_at) : null,
        isDemo: r.id === 'demo',
      });
    }

    return items;
  }

  async getMatchRow(matchId: string, q: DbQueryable = this.db): Promise<MatchDbRow | null> {
    const res = await q.query<MatchDbRow>('SELECT * FROM public.matches WHERE id = $1', [matchId]);
    return res.rows[0] ?? null;
  }

  async loadHydratedContext(
    matchId: string,
    cycleOverride?: number,
    q: DbQueryable = this.db,
  ): Promise<MatchHydratedContext> {
    const match = await this.getMatchRow(matchId, q);
    if (!match) {
      throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
    }

    const cycle = cycleOverride ?? Number(match.current_cycle);
    const [teamsRes, playersRes, inningsRes, ballsRes] = await Promise.all([
      q.query<TeamDbRow>('SELECT * FROM public.teams WHERE id IN ($1, $2)', [
        match.team_a_id,
        match.team_b_id,
      ]),
      q.query<PlayerDbRow>(
        'SELECT * FROM public.players WHERE team_id IN ($1, $2) ORDER BY batting_order ASC',
        [match.team_a_id, match.team_b_id],
      ),
      q.query<InningsDbRow>(
        'SELECT * FROM public.innings WHERE match_id = $1 AND cycle = $2 ORDER BY innings_number ASC',
        [matchId, cycle],
      ),
      q.query<BallDbRow>(
        'SELECT * FROM public.balls WHERE match_id = $1 AND cycle = $2 ORDER BY seq ASC',
        [matchId, cycle],
      ),
    ]);

    const teamA = mapTeamRow(teamsRes.rows.find((t) => t.id === match.team_a_id)!);
    const teamB = mapTeamRow(teamsRes.rows.find((t) => t.id === match.team_b_id)!);
    const teamAPlayers = playersRes.rows.filter((p) => p.team_id === match.team_a_id).map(mapPlayerRow);
    const teamBPlayers = playersRes.rows.filter((p) => p.team_id === match.team_b_id).map(mapPlayerRow);
    const playerNames = new Map<string, string>();
    for (const p of [...teamAPlayers, ...teamBPlayers]) {
      playerNames.set(p.id, p.name);
    }

    return {
      match,
      teamA,
      teamB,
      teamAPlayers,
      teamBPlayers,
      inningsRows: inningsRes.rows,
      balls: ballsRes.rows.map(mapBallRow),
      playerNames,
    };
  }

  async getScoreboard(
    matchId: string,
    cycleOverride?: number,
    q: DbQueryable = this.db,
  ): Promise<MatchScoreboard> {
    const ctx = await this.loadHydratedContext(matchId, cycleOverride, q);
    return computeMatchScoreboard({
      matchId: ctx.match.id,
      matchName: ctx.match.name,
      status: ctx.match.status,
      cycle: cycleOverride ?? Number(ctx.match.current_cycle),
      maxOvers: Number(ctx.match.max_overs),
      teamA: ctx.teamA,
      teamB: ctx.teamB,
      teamAPlayers: ctx.teamAPlayers,
      teamBPlayers: ctx.teamBPlayers,
      inningsMeta: ctx.inningsRows.map((i) => ({
        inningsNumber: Number(i.innings_number),
        battingTeamId: i.batting_team_id,
        bowlingTeamId: i.bowling_team_id,
        targetRuns: i.target_runs !== null ? Number(i.target_runs) : null,
        status: i.status,
      })),
      balls: ctx.balls,
      lastSeq: Number(ctx.match.last_seq),
      updatedAt: toIso(ctx.match.updated_at),
    });
  }

  async getWatermarkSeq(matchId: string, q: DbQueryable = this.db): Promise<number> {
    const res = await q.query<{ watermark: number }>(
      'SELECT COALESCE(MAX(seq), 0)::int AS watermark FROM public.balls WHERE match_id = $1',
      [matchId],
    );
    return Number(res.rows[0]?.watermark ?? 0);
  }

  async getBallsSince(
    matchId: string,
    sinceSeq: number,
    options?: { maxSeq?: number; limit?: number; cycle?: number },
    q: DbQueryable = this.db,
  ): Promise<BallEvent[]> {
    const match = await this.getMatchRow(matchId, q);
    if (!match) {
      throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
    }

    const params: unknown[] = [matchId, sinceSeq];
    let sql = `
      SELECT b.*
      FROM public.balls b
      WHERE b.match_id = $1 AND b.seq > $2
    `;

    if (options?.maxSeq !== undefined) {
      params.push(options.maxSeq);
      sql += ` AND b.seq <= $${params.length}`;
    }
    if (options?.cycle !== undefined) {
      params.push(options.cycle);
      sql += ` AND b.cycle = $${params.length}`;
    }
    sql += ' ORDER BY b.seq ASC';
    if (options?.limit !== undefined) {
      params.push(options.limit);
      sql += ` LIMIT $${params.length}`;
    }

    const [ballsRes, playersRes] = await Promise.all([
      q.query<BallDbRow>(sql, params),
      q.query<{ id: string; name: string }>(
        'SELECT id, name FROM public.players WHERE team_id IN ($1, $2)',
        [match.team_a_id, match.team_b_id],
      ),
    ]);

    const playerNames = new Map(playersRes.rows.map((p) => [p.id, p.name]));
    return ballsRes.rows.map((row) =>
      ballRecordToEvent(mapBallRow(row), playerNames, undefined, true),
    );
  }

  async getCommentaryForMatch(matchId: string, limit = 40): Promise<CommentaryItem[]> {
    const res = await this.db.query<{
      id: string;
      ball_id: string;
      match_id: string;
      seq: number;
      cycle: number;
      commentary: string;
      generation_status: 'pending' | 'generated' | 'unavailable';
      provider: string | null;
      created_at: Date | string;
    }>(
      `SELECT id, ball_id, match_id, seq, cycle, commentary, generation_status, provider, created_at
       FROM public.ai_commentary
       WHERE match_id = $1
       ORDER BY seq DESC
       LIMIT $2`,
      [matchId, limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      ballId: r.ball_id,
      matchId: r.match_id,
      seq: Number(r.seq),
      cycle: Number(r.cycle),
      commentary: r.commentary,
      generationStatus: r.generation_status,
      provider: r.provider,
      createdAt: toIso(r.created_at),
    }));
  }

  async getSummariesForMatch(matchId: string, cycle?: number): Promise<InningsSummaryData[]> {
    const params: unknown[] = [matchId];
    let sql = 'SELECT * FROM public.match_summaries WHERE match_id = $1';
    if (cycle !== undefined) {
      params.push(cycle);
      sql += ` AND cycle = $${params.length}`;
    }
    sql += ' ORDER BY cycle DESC, innings_number ASC LIMIT 10';
    const res = await this.db.query<{
      id: string;
      match_id: string;
      cycle: number;
      innings_number: number;
      batting_team_name: string;
      score_text: string;
      highlights: string[];
      top_batter: InningsSummaryData['topBatter'];
      best_bowler: InningsSummaryData['bestBowler'];
      key_over: InningsSummaryData['keyOver'];
      summary: string;
      provider: string | null;
      created_at: Date | string;
    }>(sql, params);
    return res.rows.map((r) => ({
      id: r.id,
      matchId: r.match_id,
      cycle: Number(r.cycle),
      inningsNumber: Number(r.innings_number),
      battingTeamName: r.batting_team_name,
      scoreText: r.score_text,
      highlights: r.highlights ?? [],
      topBatter: r.top_batter,
      bestBowler: r.best_bowler,
      keyOver: r.key_over,
      summary: r.summary,
      provider: r.provider,
      createdAt: toIso(r.created_at),
    }));
  }
}
