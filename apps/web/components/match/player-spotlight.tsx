'use client';

import { Award, Flame, Users } from 'lucide-react';
import type { MatchScoreboard } from '@krikbuzz/shared';

export function PlayerSpotlight({ scoreboard }: { scoreboard: MatchScoreboard }) {
  const allBatters = scoreboard.innings.flatMap((i) =>
    i.batters.map((b) => ({ ...b, teamShort: i.battingTeamShort })),
  );
  const allBowlers = scoreboard.innings.flatMap((i) =>
    i.bowlers.map((bw) => ({ ...bw, teamShort: i.bowlingTeamShort })),
  );

  const orangeCap = [...allBatters].sort(
    (a, b) => b.runs - a.runs || a.balls - b.balls,
  )[0];
  const purpleCap = [...allBowlers].sort(
    (a, b) => b.wickets - a.wickets || a.runs - b.runs || a.economy - b.economy,
  )[0];

  const activeInn =
    scoreboard.innings.find((i) => i.inningsNumber === scoreboard.currentInningsNumber) ??
    scoreboard.innings[scoreboard.innings.length - 1];
  const currentPartnership = activeInn?.partnerships.find((p) => p.isCurrent);

  if (!orangeCap && !purpleCap && !currentPartnership) return null;

  return (
    <section
      aria-label="Match leaders spotlight"
      className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0"
    >
      {/* Orange Cap Leader */}
      <article className="relative w-[78vw] max-w-[300px] shrink-0 snap-center overflow-hidden rounded-[28px] border border-[#F97316]/45 bg-gradient-to-br from-[#F97316]/20 via-[#171717] to-[#0A0A0A] p-5 md:w-auto md:max-w-none md:shrink">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F97316] px-2.5 py-0.5 text-[9px] font-black uppercase tracking-[0.14em] text-[#0A0A0A]">
            <Flame className="h-3 w-3" />
            Orange Cap Race
          </span>
          <span className="text-[10px] font-bold uppercase text-[#FDBA74]">
            {orangeCap?.teamShort ?? '—'}
          </span>
        </div>
        {orangeCap ? (
          <>
            <p className="mt-3 truncate text-lg font-black text-white">{orangeCap.name}</p>
            <p className="tabular-nums mt-1 text-3xl font-black text-[#F97316]">
              {orangeCap.runs}
              <span className="ml-1.5 text-sm font-bold text-white/70">
                ({orangeCap.balls})
              </span>
            </p>
            <p className="tabular-nums mt-1 text-[11px] font-semibold text-[#A3A3A3]">
              SR {orangeCap.strikeRate.toFixed(1)} · {orangeCap.fours}×4 · {orangeCap.sixes}×6
            </p>
          </>
        ) : (
          <p className="mt-4 text-xs text-[#A3A3A3]">Waiting for first run…</p>
        )}
      </article>

      {/* Purple Cap Leader */}
      <article className="relative w-[78vw] max-w-[300px] shrink-0 snap-center overflow-hidden rounded-[28px] border border-[#A855F7]/45 bg-gradient-to-br from-[#A855F7]/20 via-[#171717] to-[#0A0A0A] p-5 md:w-auto md:max-w-none md:shrink">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#A855F7] px-2.5 py-0.5 text-[9px] font-black uppercase tracking-[0.14em] text-white">
            <Award className="h-3 w-3" />
            Purple Cap Race
          </span>
          <span className="text-[10px] font-bold uppercase text-[#D8B4FE]">
            {purpleCap?.teamShort ?? '—'}
          </span>
        </div>
        {purpleCap ? (
          <>
            <p className="mt-3 truncate text-lg font-black text-white">{purpleCap.name}</p>
            <p className="tabular-nums mt-1 text-3xl font-black text-[#C084FC]">
              {purpleCap.wickets}/{purpleCap.runs}
              <span className="ml-1.5 text-sm font-bold text-white/70">
                ({purpleCap.overs})
              </span>
            </p>
            <p className="tabular-nums mt-1 text-[11px] font-semibold text-[#A3A3A3]">
              Econ {purpleCap.economy.toFixed(2)} · {purpleCap.dots} dots
            </p>
          </>
        ) : (
          <p className="mt-4 text-xs text-[#A3A3A3]">Waiting for first over…</p>
        )}
      </article>

      {/* Current Partnership */}
      <article className="relative w-[78vw] max-w-[300px] shrink-0 snap-center overflow-hidden rounded-[28px] border border-[#FDE047]/40 bg-gradient-to-br from-[#FDE047]/15 via-[#171717] to-[#0A0A0A] p-5 md:w-auto md:max-w-none md:shrink">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDE047] px-2.5 py-0.5 text-[9px] font-black uppercase tracking-[0.14em] text-[#0A0A0A]">
            <Users className="h-3 w-3" />
            Live Partnership
          </span>
          <span className="text-[10px] font-bold uppercase text-[#FDE047]">
            {activeInn?.battingTeamShort ?? '—'}
          </span>
        </div>
        {currentPartnership ? (
          <>
            <p className="mt-3 truncate text-sm font-black text-white">
              {currentPartnership.batter1Name.split(' ')[0]} &amp;{' '}
              {currentPartnership.batter2Name.split(' ')[0]}
            </p>
            <p className="tabular-nums mt-1 text-3xl font-black text-[#FDE047]">
              {currentPartnership.runs}
              <span className="ml-1.5 text-sm font-bold text-white/70">
                ({currentPartnership.balls} b)
              </span>
            </p>
            <p className="tabular-nums mt-1 text-[11px] font-semibold text-[#A3A3A3]">
              Stand RR{' '}
              {currentPartnership.balls > 0
                ? ((currentPartnership.runs * 6) / currentPartnership.balls).toFixed(2)
                : '0.00'}
            </p>
          </>
        ) : (
          <p className="mt-4 text-xs text-[#A3A3A3]">Next stand loading…</p>
        )}
      </article>
    </section>
  );
}
