'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Radio, Flame, Clock } from 'lucide-react';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { api } from '@/lib/api';
import { formatIST, getBallHypeCallout, getMatchPhase } from '@/lib/india-cricket';

export function MatchdayTicker() {
  const demo = useLiveMatchStore((s) => s.matches['demo']);
  const [istNow, setIstNow] = useState<string>('');

  const { data: matchesData } = useQuery({
    queryKey: ['matches'],
    queryFn: () => api.listMatches(),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const update = () => setIstNow(formatIST(new Date()));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);

  const realLive = matchesData?.matches.find(
    (m) => (m.id.startsWith('rss:') || m.id.startsWith('real:')) && m.status === 'live',
  );
  const sb = demo?.scoreboard;
  const activeInn =
    sb?.innings.find((i) => i.inningsNumber === sb.currentInningsNumber) ?? sb?.innings[0];
  const latestBall = demo?.balls[0];
  const phase = activeInn && sb ? getMatchPhase(activeInn.legalBalls, sb.maxOvers) : null;
  const hype = latestBall ? getBallHypeCallout(latestBall) : null;

  return (
    <div
      role="region"
      aria-label="Live matchday ticker"
      className="fixed inset-x-0 top-14 z-40 w-full overflow-hidden border-b border-white/10 bg-[#0A0A0A] text-[11px] font-bold uppercase tracking-[0.12em] text-white md:top-0 md:z-50"
    >
      {/* Subtle India Tricolor floodlight accent hairline */}
      <div
        aria-hidden="true"
        className="h-[2.5px] w-full bg-gradient-to-r from-[#F97316] via-[#FFFFFF]/80 to-[#22C55E]"
      />
      <div className="no-scrollbar mx-auto flex max-w-7xl items-center justify-between gap-3 overflow-x-auto px-3 py-1.5 whitespace-nowrap sm:gap-4 sm:px-4">
        <div className="flex items-center gap-3">
          <Link
            href="/live"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#EF4444]/20 px-2.5 py-0.5 text-[10px] font-black text-[#FCA5A5] hover:bg-[#EF4444]/30"
          >
            <Radio className="h-3 w-3 animate-pulse" />
            Matchday Live
          </Link>

          {realLive ? (
            <Link
              href={`/matches/${encodeURIComponent(realLive.id)}`}
              className="tabular-nums inline-flex items-center gap-2 text-white hover:text-[#FDE047]"
            >
              <span className="rounded-full bg-[#22C55E]/20 px-2 py-0.5 text-[9px] font-black text-[#86EFAC]">
                REAL
              </span>
              <span className="font-black text-[#FDE047]">
                {realLive.summaryScore ?? realLive.name}
              </span>
            </Link>
          ) : sb && activeInn ? (
            <Link
              href="/live"
              className="tabular-nums inline-flex items-center gap-2 text-white hover:text-[#FDE047]"
            >
              <span className="text-[#FDE047]">{activeInn.battingTeamShort}</span>
              <span className="font-black">
                {activeInn.runs}/{activeInn.wickets}
              </span>
              <span className="text-[#A3A3A3]">({activeInn.overs} ov)</span>
              <span className="text-white/40">vs</span>
              <span className="text-white/75">{activeInn.bowlingTeamShort}</span>
            </Link>
          ) : (
            <span className="text-[#A3A3A3]">Syncing Krikbuzz Arena…</span>
          )}

          {phase ? (
            <span className="hidden rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[9px] font-black text-[#FDE047] sm:inline-flex">
              {phase.label}
            </span>
          ) : null}

          {hype && hype.isBigMoment ? (
            <span
              className="hidden items-center gap-1 font-black md:inline-flex"
              style={{ color: hype.accentColor }}
            >
              <Flame className="h-3 w-3" />
              {hype.tag}
            </span>
          ) : (
            <span className="hidden text-[10px] text-white/55 md:inline">
              Har Ball. Har Moment. Har Fan.
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3 text-[10px] text-[#A3A3A3]">
          <span className="hidden lg:inline text-[#FDE047]/90">
            Mumbai · Bengaluru · Chennai · Kolkata · Delhi · Hyderabad
          </span>
          {istNow ? (
            <span className="tabular-nums inline-flex items-center gap-1 font-bold text-white/80">
              <Clock className="h-3 w-3 text-[#FDE047]" />
              {istNow}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
