import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import type { MatchListItem } from '@krikbuzz/shared';
import type { AppConfig } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { metrics } from '../../config/metrics.js';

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

export interface LiveFeedScorecardInning {
  inning: string;
  batting: Array<{
    name: string;
    dismissal: string;
    r: number;
    b: number;
    fours: number;
    sixes: number;
    sr: number;
  }>;
  bowling: Array<{
    name: string;
    o: string;
    m: number;
    r: number;
    w: number;
    eco: number;
  }>;
  totals?: { r: number; w: number; o: string };
}

export interface LiveFeedScorecard {
  id: string;
  name: string;
  status: string;
  venue: string;
  toss?: string | null;
  score: Array<{ r: number; w: number; o: number; inning: string }>;
  innings: LiveFeedScorecardInning[];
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

const rssItemSchema = z.object({
  title: z.string().min(3).max(300),
  link: z.string().optional(),
});

const safeXmlParser = new XMLParser({
  ignoreAttributes: true,
  parseTagValue: false,
  processEntities: false,
  trimValues: true,
});

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function sanitizeExternalCricketUrl(raw?: string): string | null {
  if (!raw) return null;
  const decoded = decodeXmlEntities(raw).replace(/^http:\/\//i, 'https://');
  try {
    const parsed = new URL(decoded);
    if (parsed.protocol !== 'https:') return null;
    if (
      parsed.hostname !== 'www.espncricinfo.com' &&
      parsed.hostname !== 'espncricinfo.com' &&
      parsed.hostname !== 'www.cricinfo.com' &&
      parsed.hostname !== 'cricinfo.com' &&
      parsed.hostname !== 'static.cricinfo.com' &&
      !parsed.hostname.endsWith('.espncricinfo.com')
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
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

export function parseRssMatches(xml: string): { matches: MatchListItem[]; pubDate: string | null } {
  if (!xml || xml.length > 2_000_000 || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
    return { matches: [], pubDate: null };
  }

  let parsedDoc: {
    rss?: {
      channel?: {
        pubDate?: string;
        item?: unknown;
      };
    };
  };
  try {
    parsedDoc = safeXmlParser.parse(xml) as typeof parsedDoc;
  } catch {
    return { matches: [], pubDate: null };
  }

  const channel = parsedDoc?.rss?.channel;
  if (!channel) return { matches: [], pubDate: null };

  const rawPubDate = typeof channel.pubDate === 'string' ? Date.parse(channel.pubDate.trim()) : NaN;
  const pubDate = Number.isFinite(rawPubDate) ? new Date(rawPubDate).toISOString() : null;

  const rawItems = Array.isArray(channel.item)
    ? channel.item
    : channel.item
      ? [channel.item]
      : [];

  const items: MatchListItem[] = [];
  for (const entry of rawItems.slice(0, 60)) {
    const validated = rssItemSchema.safeParse(entry);
    if (!validated.success) continue;

    const title = decodeXmlEntities(validated.data.title);
    const link = sanitizeExternalCricketUrl(validated.data.link);
    const matchIdNum =
      link?.match(/match\/(\d+)\.html/i)?.[1] ??
      title.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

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
  private cricApiCache: { expiresAt: number; cachedAt: string; matches: MatchListItem[] } | null = null;
  private rssCache: { expiresAt: number; cachedAt: string; matches: MatchListItem[]; pubDate: string | null } | null = null;
  private squadCache = new Map<string, { expiresAt: number; squads: LiveFeedSquad[] }>();
  private scorecardCache = new Map<string, { expiresAt: number; scorecard: LiveFeedScorecard }>();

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
    stale: boolean;
    cachedAt: string | null;
  }> {
    const [apiRes, rss] = await Promise.all([
      this.config.cricketDataApiKey
        ? this.fetchFromCricketDataApi()
        : Promise.resolve({ matches: [] as MatchListItem[], stale: false, cachedAt: null as string | null }),
      this.fetchFromPublicRss(),
    ]);

    const combined = [
      ...apiRes.matches.filter((m) => m.status === 'live'),
      ...rss.matches.filter((m) => m.status === 'live'),
      ...apiRes.matches.filter((m) => m.status === 'upcoming'),
      ...rss.matches.filter((m) => m.status === 'upcoming'),
      ...apiRes.matches.filter((m) => m.status === 'completed'),
    ];

    if (combined.length > 0) {
      const source = apiRes.matches.length > 0 ? 'cricketdata_api' : 'espncricinfo_rss';
      return {
        matches: combined,
        source,
        pubDate: rss.pubDate ?? apiRes.cachedAt,
        stale: apiRes.stale && rss.stale,
        cachedAt: rss.cachedAt ?? apiRes.cachedAt,
      };
    }
    return { matches: [], source: 'none', pubDate: null, stale: false, cachedAt: null };
  }

  private async fetchFromPublicRss(): Promise<{
    matches: MatchListItem[];
    pubDate: string | null;
    stale: boolean;
    cachedAt: string | null;
  }> {
    const now = Date.now();
    if (this.rssCache && this.rssCache.expiresAt > now) {
      metrics.liveFeedCacheTotal.inc({ source: 'espncricinfo_rss', result: 'hit' });
      return {
        matches: this.rssCache.matches,
        pubDate: this.rssCache.pubDate,
        stale: false,
        cachedAt: this.rssCache.cachedAt,
      };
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
        metrics.liveFeedCacheTotal.inc({ source: 'espncricinfo_rss', result: this.rssCache ? 'stale' : 'miss' });
        return this.rssCache
          ? {
              matches: this.rssCache.matches,
              pubDate: this.rssCache.pubDate,
              stale: true,
              cachedAt: this.rssCache.cachedAt,
            }
          : { matches: [], pubDate: null, stale: false, cachedAt: null };
      }
      const xml = await res.text();
      const parsed = parseRssMatches(xml);
      const cachedAt = new Date(now).toISOString();
      this.rssCache = {
        expiresAt: now + RSS_TTL_MS,
        cachedAt,
        matches: parsed.matches,
        pubDate: parsed.pubDate,
      };
      metrics.liveFeedCacheTotal.inc({ source: 'espncricinfo_rss', result: 'miss' });
      return { ...parsed, stale: false, cachedAt };
    } catch (err) {
      logger.warn('Failed to read ESPNcricinfo public RSS feed', {
        scope: 'live-feed',
        error: err instanceof Error ? err.message : String(err),
      });
      metrics.liveFeedCacheTotal.inc({ source: 'espncricinfo_rss', result: this.rssCache ? 'stale' : 'miss' });
      return this.rssCache
        ? {
            matches: this.rssCache.matches,
            pubDate: this.rssCache.pubDate,
            stale: true,
            cachedAt: this.rssCache.cachedAt,
          }
        : { matches: [], pubDate: null, stale: false, cachedAt: null };
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchFromCricketDataApi(): Promise<{
    matches: MatchListItem[];
    stale: boolean;
    cachedAt: string | null;
  }> {
    const now = Date.now();
    if (this.cricApiCache && this.cricApiCache.expiresAt > now) {
      metrics.liveFeedCacheTotal.inc({ source: 'cricketdata_api', result: 'hit' });
      return { matches: this.cricApiCache.matches, stale: false, cachedAt: this.cricApiCache.cachedAt };
    }

    const url = `https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(this.config.cricketDataApiKey)}&offset=0`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        metrics.liveFeedCacheTotal.inc({ source: 'cricketdata_api', result: this.cricApiCache ? 'stale' : 'miss' });
        return this.cricApiCache
          ? { matches: this.cricApiCache.matches, stale: true, cachedAt: this.cricApiCache.cachedAt }
          : { matches: [], stale: false, cachedAt: null };
      }
      const json = (await res.json()) as {
        status?: string;
        data?: CricApiMatch[];
      };
      if (json.status !== 'success' || !Array.isArray(json.data)) {
        metrics.liveFeedCacheTotal.inc({ source: 'cricketdata_api', result: this.cricApiCache ? 'stale' : 'miss' });
        return this.cricApiCache
          ? { matches: this.cricApiCache.matches, stale: true, cachedAt: this.cricApiCache.cachedAt }
          : { matches: [], stale: false, cachedAt: null };
      }

      const mapped: MatchListItem[] = json.data
        .slice(0, 15)
        .map((m) => {
          const status: MatchListItem['status'] = m.matchEnded
            ? 'completed'
            : m.matchStarted
              ? 'live'
              : 'upcoming';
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
            status,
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
            completedAt: m.matchEnded ? m.dateTimeGMT ?? null : null,
            isDemo: false,
            sourceLabel: 'CricketData API',
          };
        });

      const cachedAt = new Date(now).toISOString();
      // Cache for 20 minutes to protect CricketData.org 100 hits/day free tier
      this.cricApiCache = { expiresAt: now + 20 * 60_000, cachedAt, matches: mapped };
      metrics.liveFeedCacheTotal.inc({ source: 'cricketdata_api', result: 'miss' });
      return { matches: mapped, stale: false, cachedAt };
    } catch {
      metrics.liveFeedCacheTotal.inc({ source: 'cricketdata_api', result: this.cricApiCache ? 'stale' : 'miss' });
      return this.cricApiCache
        ? { matches: this.cricApiCache.matches, stale: true, cachedAt: this.cricApiCache.cachedAt }
        : { matches: [], stale: false, cachedAt: null };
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
      this.squadCache.set(cricApiMatchId, { expiresAt: now + 60 * 60_000, squads });
      return squads;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchRealScorecard(cricApiMatchId: string): Promise<LiveFeedScorecard | null> {
    if (!this.config.cricketDataApiKey) return null;
    const now = Date.now();
    const cached = this.scorecardCache.get(cricApiMatchId);
    if (cached && cached.expiresAt > now) return cached.scorecard;

    const url = `https://api.cricapi.com/v1/match_scorecard?apikey=${encodeURIComponent(this.config.cricketDataApiKey)}&id=${encodeURIComponent(cricApiMatchId)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        status?: string;
        data?: {
          id?: string;
          name?: string;
          status?: string;
          venue?: string;
          tossWinner?: string;
          tossChoice?: string;
          score?: Array<{ r: number; w: number; o: number; inning: string }>;
          scorecard?: Array<{
            inning?: string;
            batting?: Array<{
              batsman?: { name?: string };
              ['dismissal-text']?: string;
              r?: number;
              b?: number;
              ['4s']?: number;
              ['6s']?: number;
              sr?: number;
            }>;
            bowling?: Array<{
              bowler?: { name?: string };
              o?: number | string;
              m?: number;
              r?: number;
              w?: number;
              eco?: number;
            }>;
            totals?: { R?: number; W?: number; O?: number | string };
          }>;
        };
      };
      if (json.status !== 'success' || !json.data) return null;
      const d = json.data;
      const scorecard: LiveFeedScorecard = {
        id: d.id ?? cricApiMatchId,
        name: d.name ?? 'Live Match',
        status: d.status ?? '',
        venue: d.venue ?? 'International Venue',
        toss:
          d.tossWinner && d.tossChoice
            ? `${d.tossWinner} won the toss and opted to ${d.tossChoice}`
            : null,
        score: d.score ?? [],
        innings: (d.scorecard ?? []).map((sc) => ({
          inning: sc.inning ?? 'Innings',
          batting: (sc.batting ?? []).map((b) => ({
            name: b.batsman?.name ?? 'Batter',
            dismissal: b['dismissal-text'] ?? 'not out',
            r: Number(b.r ?? 0),
            b: Number(b.b ?? 0),
            fours: Number(b['4s'] ?? 0),
            sixes: Number(b['6s'] ?? 0),
            sr: Number(b.sr ?? 0),
          })),
          bowling: (sc.bowling ?? []).map((bw) => ({
            name: bw.bowler?.name ?? 'Bowler',
            o: String(bw.o ?? '0'),
            m: Number(bw.m ?? 0),
            r: Number(bw.r ?? 0),
            w: Number(bw.w ?? 0),
            eco: Number(bw.eco ?? 0),
          })),
          totals: sc.totals
            ? { r: Number(sc.totals.R ?? 0), w: Number(sc.totals.W ?? 0), o: String(sc.totals.O ?? '0') }
            : undefined,
        })),
      };
      this.scorecardCache.set(cricApiMatchId, { expiresAt: now + 10 * 60_000, scorecard });
      return scorecard;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
