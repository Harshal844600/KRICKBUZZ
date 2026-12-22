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

const RSS_FEED_URL = 'https://static.cricinfo.com/rss/livescores.xml';
const RSS_TTL_MS = 120_000; // Respects feed <ttl>2</ttl> (2 minutes)

const TEAM_COLORS: Record<string, string> = {
  IND: '#3B82F6',
  'IND-W': '#3B82F6',
  SL: '#1D4ED8',
  AUS: '#FACC15',
  'AUS-W': '#FACC15',
  SA: '#16A34A',
  'SA-W': '#16A34A',
  ENG: '#EF4444',
  'ENG-W': '#EF4444',
  PAK: '#15803D',
  NZ: '#171717',
  'NZ-W': '#171717',
  BAN: '#059669',
  'BAN-W': '#059669',
  WI: '#7F1D1D',
  AFG: '#2563EB',
  MM: '#FDE047',
  BS: '#EF4444',
  DS: '#60A5FA',
  TOK: '#A855F7',
  AS: '#38BDF8',
  ST: '#22C55E',
};

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function makeShortCode(teamName: string): string {
  const clean = teamName.replace(/\s+/g, ' ').trim();
  const isWomen = /\bWomen\b/i.test(clean);
  const base = clean.replace(/\bWomen\b/i, '').trim();

  const known: Record<string, string> = {
    India: 'IND',
    'South Africa': 'SA',
    'Sri Lanka': 'SL',
    Australia: 'AUS',
    England: 'ENG',
    Pakistan: 'PAK',
    'New Zealand': 'NZ',
    Bangladesh: 'BAN',
    'West Indies': 'WI',
    Afghanistan: 'AFG',
    Ireland: 'IRE',
    Zimbabwe: 'ZIM',
    Scotland: 'SCO',
    Netherlands: 'NED',
  };

  if (known[base]) {
    return isWomen ? `${known[base]}-W` : known[base]!;
  }

  const words = base.split(' ').filter(Boolean);
  if (words.length >= 2) {
    const initials = words
      .map((w) => w[0] ?? '')
      .join('')
      .slice(0, 3)
      .toUpperCase();
    return isWomen ? `${initials}W` : initials;
  }
  return base.slice(0, 3).toUpperCase();
}

function splitTeamAndScore(segment: string): { team: string; score: string | null; batting: boolean } {
  const trimmed = segment.trim();
  const match = trimmed.match(/^(.+?)\s+(\d+(?:\/\d+)?(?:\s*&\s*\d+(?:\/\d+)?)?\s*\*?)$/);
  if (match) {
    const rawScore = match[2]!.trim();
    return {
      team: match[1]!.trim(),
      score: rawScore.replace(/\*$/, '').trim(),
      batting: rawScore.endsWith('*'),
    };
  }
  return { team: trimmed, score: null, batting: false };
}

function parseRssMatches(xml: string): { matches: MatchListItem[]; pubDate: string | null } {
  const pubMatch = xml.match(/<pubDate>([^<]+)<\/pubDate>/i);
  const pubDate = pubMatch ? new Date(pubMatch[1]!.trim()).toISOString() : null;

  const items: MatchListItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let m: RegExpExecArray | null;

  while ((m = itemRegex.exec(xml)) !== null) {
    const block = m[1]!;
    const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1];
    const linkRaw = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1];
    if (!titleRaw) continue;

    const title = decodeXmlEntities(titleRaw);
    const link = linkRaw
      ? decodeXmlEntities(linkRaw).replace(/^http:\/\//i, 'https://')
      : null;
    const matchIdNum = link?.match(/match\/(\d+)\.html/i)?.[1] ?? title.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

    const parts = title.split(/\s+v\s+/i);
    if (parts.length !== 2) continue;

    const sideA = splitTeamAndScore(parts[0]!);
    const sideB = splitTeamAndScore(parts[1]!);
    const shortA = makeShortCode(sideA.team);
    const shortB = makeShortCode(sideB.team);
    const hasScores = Boolean(sideA.score || sideB.score);
    const summaryScore = hasScores
      ? `${shortA} ${sideA.score ?? 'Yet to bat'}${sideA.batting ? '*' : ''}  ·  ${shortB} ${sideB.score ?? 'Yet to bat'}${sideB.batting ? '*' : ''}`
      : null;

    const battingTeam = sideA.batting ? sideA.team : sideB.batting ? sideB.team : null;
    const formatGuess =
      /women/i.test(title) && (sideA.score?.startsWith('3') || sideB.score?.startsWith('3'))
        ? 'ODI / INTL'
        : hasScores
          ? 'LIVE MATCH'
          : 'UPCOMING';

    items.push({
      id: `rss:${matchIdNum}`,
      name: `${sideA.team} vs ${sideB.team}`,
      venue: 'Official ESPNcricinfo Live Feed',
      format: formatGuess,
      status: hasScores ? 'live' : 'upcoming',
      currentCycle: 1,
      maxOvers: 20,
      lastSeq: 0,
      teamA: {
        id: `rss-ta-${matchIdNum}`,
        name: sideA.team,
        shortName: shortA,
        primaryColor: TEAM_COLORS[shortA] ?? '#FDE047',
        secondaryColor: '#0A0A0A',
      },
      teamB: {
        id: `rss-tb-${matchIdNum}`,
        name: sideB.team,
        shortName: shortB,
        primaryColor: TEAM_COLORS[shortB] ?? '#60A5FA',
        secondaryColor: '#0A0A0A',
      },
      summaryScore,
      resultText: battingTeam ? `${battingTeam} currently batting` : hasScores ? 'Live in progress' : 'Scheduled fixture',
      startedAt: pubDate,
      completedAt: null,
      isDemo: false,
      externalUrl: link,
      sourceLabel: 'ESPNcricinfo RSS',
      updatedAtLabel: pubDate,
    });
  }

  return { matches: items, pubDate };
}

/**
 * Real-time cricket feed service:
 * 1. Primary rich provider: CricketData.org API when CRICKETDATA_API_KEY is configured (includes real player squads).
 * 2. Automatic zero-key fallback: ESPNcricinfo's official public RSS syndication feed (livescores.xml, TTL 2m)
 *    so the application ALWAYS displays genuine live matches happening right now instead of only demo data!
 */
export class LiveCricketFeedService {
  private cricApiCache: { expiresAt: number; matches: MatchListItem[] } | null = null;
  private rssCache: { expiresAt: number; matches: MatchListItem[]; pubDate: string | null } | null = null;
  private squadCache = new Map<string, { expiresAt: number; squads: LiveFeedSquad[] }>();

  constructor(private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return Boolean(this.config.cricketDataApiKey);
  }

  shouldShowOnlyReal(): boolean {
    return this.config.showOnlyRealMatches;
  }

  async fetchCurrentRealMatches(): Promise<{
    matches: MatchListItem[];
    source: 'cricketdata_api' | 'espncricinfo_rss' | 'none';
    pubDate: string | null;
  }> {
    if (this.config.cricketDataApiKey) {
      const apiMatches = await this.fetchFromCricketDataApi();
      if (apiMatches.length > 0) {
        return { matches: apiMatches, source: 'cricketdata_api', pubDate: new Date().toISOString() };
      }
    }

    const rss = await this.fetchFromPublicRss();
    if (rss.matches.length > 0) {
      return { matches: rss.matches, source: 'espncricinfo_rss', pubDate: rss.pubDate };
    }
    return { matches: [], source: 'none', pubDate: null };
  }

  private async fetchFromPublicRss(): Promise<{ matches: MatchListItem[]; pubDate: string | null }> {
    const now = Date.now();
    if (this.rssCache && this.rssCache.expiresAt > now) {
      return { matches: this.rssCache.matches, pubDate: this.rssCache.pubDate };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(RSS_FEED_URL, {
        signal: controller.signal,
        headers: { 'User-Agent': 'KrikbuzzLive/1.0 (+RSS-reader)' },
      });
      if (!res.ok) {
        logger.warn('ESPNcricinfo RSS returned non-200', { scope: 'live-feed', status: res.status });
        return this.rssCache
          ? { matches: this.rssCache.matches, pubDate: this.rssCache.pubDate }
          : { matches: [], pubDate: null };
      }
      const xml = await res.text();
      const parsed = parseRssMatches(xml);
      this.rssCache = {
        expiresAt: now + RSS_TTL_MS,
        matches: parsed.matches,
        pubDate: parsed.pubDate,
      };
      return parsed;
    } catch (err) {
      logger.warn('Failed to read ESPNcricinfo public RSS feed', {
        scope: 'live-feed',
        error: err instanceof Error ? err.message : String(err),
      });
      return this.rssCache
        ? { matches: this.rssCache.matches, pubDate: this.rssCache.pubDate }
        : { matches: [], pubDate: null };
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchFromCricketDataApi(): Promise<MatchListItem[]> {
    const now = Date.now();
    if (this.cricApiCache && this.cricApiCache.expiresAt > now) {
      return this.cricApiCache.matches;
    }

    const url = `https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(this.config.cricketDataApiKey)}&offset=0`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        return this.cricApiCache?.matches ?? [];
      }
      const json = (await res.json()) as {
        status?: string;
        data?: CricApiMatch[];
      };
      if (json.status !== 'success' || !Array.isArray(json.data)) {
        return this.cricApiCache?.matches ?? [];
      }

      const mapped: MatchListItem[] = json.data
        .filter((m) => !m.matchEnded)
        .map((m) => {
          const isLive = Boolean(m.matchStarted);
          const tAName = m.teamInfo?.[0]?.name ?? m.teams?.[0] ?? 'Team A';
          const tBName = m.teamInfo?.[1]?.name ?? m.teams?.[1] ?? 'Team B';
          const tAShort = (m.teamInfo?.[0]?.shortname ?? makeShortCode(tAName)).toUpperCase();
          const tBShort = (m.teamInfo?.[1]?.shortname ?? makeShortCode(tBName)).toUpperCase();
          const summaryScore =
            Array.isArray(m.score) && m.score.length > 0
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
              primaryColor: TEAM_COLORS[tAShort] ?? '#FDE047',
              secondaryColor: '#0A0A0A',
              logoUrl: m.teamInfo?.[0]?.img ?? null,
            },
            teamB: {
              id: `real-tb-${m.id}`,
              name: tBName,
              shortName: tBShort,
              primaryColor: TEAM_COLORS[tBShort] ?? '#60A5FA',
              secondaryColor: '#0A0A0A',
              logoUrl: m.teamInfo?.[1]?.img ?? null,
            },
            summaryScore,
            resultText: m.status ?? null,
            startedAt: m.dateTimeGMT ?? null,
            completedAt: null,
            isDemo: false,
            sourceLabel: 'CricketData API',
          };
        });

      this.cricApiCache = { expiresAt: now + 30_000, matches: mapped };
      return mapped;
    } catch {
      return this.cricApiCache?.matches ?? [];
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchRealSquad(cricApiMatchId: string): Promise<LiveFeedSquad[]> {
    if (!this.config.cricketDataApiKey) return [];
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
        shortName: (s.shortname ?? makeShortCode(s.teamName)).toUpperCase(),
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
