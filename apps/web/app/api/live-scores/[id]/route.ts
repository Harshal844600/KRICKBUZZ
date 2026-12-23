import { NextResponse } from 'next/server';
import {
  fetchScorecardById,
  fetchSquadById,
  findBestCricScoreMatch,
  getCricScoreIndex,
} from '@/lib/cricscore-resolver';

export const revalidate = 600;

const RSS_FEED_URL = 'https://static.cricinfo.com/rss/livescores.xml';

function decodeXml(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function splitTeamAndScore(segment: string): { team: string; score: string | null } {
  const trimmed = segment.trim();
  const match = trimmed.match(/^(.+?)\s+(\d+(?:\/\d+)?(?:\s*&\s*\d+(?:\/\d+)?)?\s*\*?)$/);
  if (match) {
    return { team: match[1]!.trim(), score: match[2]!.replace(/\*$/, '').trim() };
  }
  return { team: trimmed, score: null };
}

async function resolveRssMatchInfo(
  numericId: string,
): Promise<{ teamA: string; teamB: string; summaryScore: string | null } | null> {
  try {
    const res = await fetch(RSS_FEED_URL, {
      next: { revalidate: 60 },
      headers: { 'User-Agent': 'KrikbuzzLive/1.0 (+RSS-reader)' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const xml = await res.text();
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
      const block = m[1] ?? '';
      const link = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '';
      const idNum = link.match(/match\/(\d+)\.html/i)?.[1];
      if (idNum !== numericId) continue;
      const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1];
      if (!titleRaw) return null;
      const parts = decodeXml(titleRaw).split(/\s+v\s+/i);
      if (parts.length !== 2) return null;
      const sideA = splitTeamAndScore(parts[0]!);
      const sideB = splitTeamAndScore(parts[1]!);
      return {
        teamA: sideA.team,
        teamB: sideB.team,
        summaryScore: [sideA.score, sideB.score].filter(Boolean).join(' · ') || null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const rawId = decodeURIComponent(id).trim();
  const url = new URL(req.url);
  const includeSquad = url.searchParams.get('includeSquad') === '1';
  const apiKey = process.env.CRICKETDATA_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      {
        scorecard: null,
        squads: [],
        configured: false,
        error: 'Live player scorecard feed is currently syncing.',
      },
      { status: 200 },
    );
  }

  let cricApiId: string | null = null;
  if (rawId.startsWith('real:')) {
    cricApiId = rawId.slice(5);
  } else if (rawId.startsWith('rss:')) {
    const numericId = rawId.slice(4);
    const rssInfo = await resolveRssMatchInfo(numericId);
    if (rssInfo) {
      const entries = await getCricScoreIndex(apiKey);
      const match = findBestCricScoreMatch(entries, rssInfo);
      if (match) cricApiId = match.id;
    }
  } else if (/^[0-9a-f-]{20,}$/i.test(rawId)) {
    cricApiId = rawId;
  }

  if (!cricApiId) {
    return NextResponse.json(
      {
        scorecard: null,
        squads: [],
        configured: true,
        error: 'Player-by-player scorecard is not yet published for this fixture.',
      },
      { status: 200 },
    );
  }

  const [scorecard, squads] = await Promise.all([
    fetchScorecardById(apiKey, cricApiId),
    includeSquad ? fetchSquadById(apiKey, cricApiId) : Promise.resolve([]),
  ]);

  return NextResponse.json({
    scorecard,
    squads,
    resolvedId: cricApiId,
    configured: true,
  });
}
