import type { MatchListItem } from '@krikbuzz/shared';
import type { AppConfig } from '../../config/env.js';
import { logger } from '../../config/logger.js';

interface CricApiMatch {
  id: string;
  name: string;
  matchType?: string;
  status?: string;
  venue?: string;
  dateTimeGMT?: string;
  teams?: string[];
  teamInfo?: Array<{ name: string; shortname?: string; img?: string }>;
  score?: Array<{ r: number; w: number; o: number; inning: string }>;
  matchStarted?: boolean;
  matchEnded?: boolean;
}

interface CricApiSquadResponse {
  data?: Array<{
    teamName: string;
    shortname?: string;
    players?: Array<{ id: string; name: string; role?: string }>;
  }>;
}

export interface LiveFeedSquad {
  teamName: string;
  shortName: string;
  players: Array<{ id: string; name: string; role: string }>;
}

/**
 * Adapter for real-time cricket match data via CricketData.org (api.cricapi.com).
 * Never fabricates live matches or scores when CRICKETDATA_API_KEY is absent.
 */
export class LiveCricketFeedService {
  private cache: { expiresAt: number; matches: MatchListItem[] } | null = null;
  private squadCache = new Map<string, { expiresAt: number; squads: LiveFeedSquad[] }>();

  constructor(private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return Boolean(this.config.cricketDataApiKey);
  }

  shouldShowOnlyReal(): boolean {
    return this.config.showOnlyRealMatches && this.isConfigured();
  }

  async fetchCurrentRealMatches(): Promise<MatchListItem[]> {
    if (!this.isConfigured()) return [];

    const now = Date.now();
    if (this.cache && this.cache.expiresAt > now) {
      return this.cache.matches;
    }

    const url = `https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(this.config.cricketDataApiKey)}&offset=0`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        logger.warn('CricketData.org HTTP error', { scope: 'live-feed', status: res.status });
        return this.cache?.matches ?? [];
      }
      const json = (await res.json()) as {
        status?: string;
        data?: CricApiMatch[];
        reason?: string;
      };
      if (json.status !== 'success' || !Array.isArray(json.data)) {
        logger.warn('CricketData.org returned non-success status', {
          scope: 'live-feed',
          reason: json.reason ?? 'unknown',
        });
        return this.cache?.matches ?? [];
      }

      const mapped: MatchListItem[] = json.data
        .filter((m) => !m.matchEnded) // both live matches AND upcoming scheduled fixtures
        .map((m) => {
          const isLive = Boolean(m.matchStarted);
          const tAName = m.teamInfo?.[0]?.name ?? m.teams?.[0] ?? 'Team A';
          const tBName = m.teamInfo?.[1]?.name ?? m.teams?.[1] ?? 'Team B';
          const tAShort = (m.teamInfo?.[0]?.shortname ?? tAName.slice(0, 3)).toUpperCase();
          const tBShort = (m.teamInfo?.[1]?.shortname ?? tBName.slice(0, 3)).toUpperCase();
          const summaryScore = Array.isArray(m.score) && m.score.length > 0
            ? m.score.map((s) => `${s.r}/${s.w} (${s.o})`).join(' · ')
            : null;

          return {
            id: `real:${m.id}`,
            name: m.name,
            venue: m.venue ?? 'International Venue',
            format: (m.matchType ?? 'T20').toUpperCase(),
            status: isLive ? 'live' : 'upcoming',
            currentCycle: 1,
            maxOvers: m.matchType === 't20' ? 20 : m.matchType === 'odi' ? 50 : 90,
            lastSeq: 0,
            teamA: {
              id: `real-ta-${m.id}`,
              name: tAName,
              shortName: tAShort,
              primaryColor: '#FDE047',
              secondaryColor: '#0A0A0A',
              logoUrl: m.teamInfo?.[0]?.img ?? null,
            },
            teamB: {
              id: `real-tb-${m.id}`,
              name: tBName,
              shortName: tBShort,
              primaryColor: '#60A5FA',
              secondaryColor: '#0A0A0A',
              logoUrl: m.teamInfo?.[1]?.img ?? null,
            },
            summaryScore,
            resultText: m.status ?? null,
            startedAt: m.dateTimeGMT ?? null,
            completedAt: null,
            isDemo: false,
          };
        });

      this.cache = { expiresAt: now + 30_000, matches: mapped };
      return mapped;
    } catch (err) {
      logger.warn('Failed to fetch CricketData.org live matches', {
        scope: 'live-feed',
        error: err instanceof Error ? err.message : String(err),
      });
      return this.cache?.matches ?? [];
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchRealSquad(cricApiMatchId: string): Promise<LiveFeedSquad[]> {
    if (!this.isConfigured()) return [];
    const now = Date.now();
    const cached = this.squadCache.get(cricApiMatchId);
    if (cached && cached.expiresAt > now) return cached.squads;

    const url = `https://api.cricapi.com/v1/match_squad?apikey=${encodeURIComponent(this.config.cricketDataApiKey)}&id=${encodeURIComponent(cricApiMatchId)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return [];
      const json = (await res.json()) as CricApiSquadResponse;
      const squads: LiveFeedSquad[] = (json.data ?? []).map((s) => ({
        teamName: s.teamName,
        shortName: (s.shortname ?? s.teamName.slice(0, 3)).toUpperCase(),
        players: (s.players ?? []).map((p) => ({
          id: p.id,
          name: p.name,
          role: p.role ?? 'Player',
        })),
      }));
      this.squadCache.set(cricApiMatchId, { expiresAt: now + 5 * 60_000, squads });
      return squads;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
