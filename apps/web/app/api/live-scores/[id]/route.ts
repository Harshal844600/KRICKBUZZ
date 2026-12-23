import { NextResponse } from 'next/server';

export const revalidate = 600;

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const rawId = decodeURIComponent(id).trim();
  const isRealApi = rawId.startsWith('real:');
  const cricApiId = isRealApi ? rawId.slice(5) : rawId;
  const apiKey = process.env.CRICKETDATA_API_KEY?.trim();

  if (!isRealApi || !apiKey) {
    return NextResponse.json(
      {
        scorecard: null,
        squads: [],
        configured: Boolean(apiKey),
        error: apiKey
          ? 'Detailed player scorecard is only available for CricketData API matches.'
          : 'Add CRICKETDATA_API_KEY to Vercel or .env to unlock full player-by-player scorecards and squads.',
      },
      { status: 200 },
    );
  }

  try {
    const [scRes, sqRes] = await Promise.all([
      fetch(
        `https://api.cricapi.com/v1/match_scorecard?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(cricApiId)}`,
        { next: { revalidate: 600 }, signal: AbortSignal.timeout(7000) },
      ),
      fetch(
        `https://api.cricapi.com/v1/match_squad?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(cricApiId)}`,
        { next: { revalidate: 3600 }, signal: AbortSignal.timeout(7000) },
      ),
    ]);

    let scorecard = null;
    if (scRes.ok) {
      const json = (await scRes.json()) as {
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
      if (json.status === 'success' && json.data) {
        const d = json.data;
        scorecard = {
          id: d.id ?? cricApiId,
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
              ? {
                  r: Number(sc.totals.R ?? 0),
                  w: Number(sc.totals.W ?? 0),
                  o: String(sc.totals.O ?? '0'),
                }
              : undefined,
          })),
        };
      }
    }

    let squads: Array<{
      teamName: string;
      shortName: string;
      players: Array<{ id: string; name: string; role: string }>;
    }> = [];
    if (sqRes.ok) {
      const sqJson = (await sqRes.json()) as {
        data?: Array<{
          teamName: string;
          shortname?: string;
          players?: Array<{ id: string; name: string; role?: string }>;
        }>;
      };
      squads = (sqJson.data ?? []).map((s) => ({
        teamName: s.teamName,
        shortName: (s.shortname ?? s.teamName.slice(0, 3)).toUpperCase(),
        players: (s.players ?? []).map((p) => ({
          id: p.id,
          name: p.name,
          role: p.role ?? 'Player',
        })),
      }));
    }

    return NextResponse.json({ scorecard, squads, configured: true });
  } catch {
    return NextResponse.json(
      { scorecard: null, squads: [], configured: true, error: 'Failed to reach CricketData API.' },
      { status: 502 },
    );
  }
}
