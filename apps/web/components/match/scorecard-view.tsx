'use client';

import { useState } from 'react';
import type { MatchScoreboard } from '@krikbuzz/shared';
import { cn } from '@/lib/utils';

export function ScorecardView({ scoreboard }: { scoreboard: MatchScoreboard }) {
  const [selectedInnings, setSelectedInnings] = useState<number>(
    scoreboard.currentInningsNumber,
  );
  const inn =
    scoreboard.innings.find((i) => i.inningsNumber === selectedInnings) ??
    scoreboard.innings[0];

  if (!inn) {
    return (
      <div className="glass-panel-dark p-10 text-center text-sm text-[#A3A3A3]">
        No innings data recorded yet.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Innings selector */}
      <div className="flex flex-wrap gap-2">
        {scoreboard.innings.map((i) => (
          <button
            key={i.inningsNumber}
            type="button"
            onClick={() => setSelectedInnings(i.inningsNumber)}
            className={cn(
              'rounded-full px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider transition',
              inn.inningsNumber === i.inningsNumber
                ? 'bg-[#FDE047] text-[#0A0A0A]'
                : 'border border-white/15 bg-white/[0.06] text-white/80 hover:bg-white/10',
            )}
          >
            Inn {i.inningsNumber}: {i.battingTeamShort}{' '}
            <span className="tabular-nums ml-1">
              {i.runs}/{i.wickets} ({i.overs})
            </span>
          </button>
        ))}
      </div>

      {/* Batting Table */}
      <div className="glass-panel-dark overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h3 className="text-sm font-black uppercase tracking-wider text-[#FDE047]">
            Batting · {inn.battingTeamName}
          </h3>
          <span className="tabular-nums text-xs font-bold text-white/75">
            RR {inn.runRate.toFixed(2)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-[0.14em] text-[#A3A3A3]">
                <th className="px-6 py-3">Batter</th>
                <th className="px-3 py-3 text-right">R</th>
                <th className="px-3 py-3 text-right">B</th>
                <th className="px-3 py-3 text-right">4s</th>
                <th className="px-3 py-3 text-right">6s</th>
                <th className="px-6 py-3 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07]">
              {inn.batters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-xs text-[#A3A3A3]">
                    Batting innings hasn&apos;t started yet.
                  </td>
                </tr>
              ) : (
                inn.batters.map((b) => (
                  <tr key={b.playerId} className={b.onStrike ? 'bg-[#FDE047]/[0.06]' : ''}>
                    <td className="px-6 py-3">
                      <p className="font-bold text-white">
                        {b.name}
                        {b.onStrike ? <span className="ml-1 text-[#FDE047]">*</span> : null}
                      </p>
                      <p className="text-[11px] text-[#A3A3A3]">{b.dismissalText}</p>
                    </td>
                    <td className="tabular-nums px-3 py-3 text-right font-black text-white">
                      {b.runs}
                    </td>
                    <td className="tabular-nums px-3 py-3 text-right text-[#A3A3A3]">{b.balls}</td>
                    <td className="tabular-nums px-3 py-3 text-right text-[#A3A3A3]">{b.fours}</td>
                    <td className="tabular-nums px-3 py-3 text-right text-[#A3A3A3]">{b.sixes}</td>
                    <td className="tabular-nums px-6 py-3 text-right font-semibold text-[#FDE047]">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-white/[0.03] px-6 py-3 text-xs">
          <span className="font-bold uppercase tracking-wider text-[#A3A3A3]">
            Extras:{' '}
            <strong className="tabular-nums text-white">{inn.extras.total}</strong> (Wd{' '}
            {inn.extras.wides}, Nb {inn.extras.noBalls}, B {inn.extras.byes}, Lb{' '}
            {inn.extras.legByes})
          </span>
          <span className="tabular-nums font-black text-white">
            Total: {inn.runs}/{inn.wickets} ({inn.overs} ov)
          </span>
        </div>
      </div>

      {/* Bowling Table */}
      <div className="glass-panel-dark overflow-hidden">
        <div className="border-b border-white/10 px-6 py-4">
          <h3 className="text-sm font-black uppercase tracking-wider text-[#FDE047]">
            Bowling · {inn.bowlingTeamName}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-[0.14em] text-[#A3A3A3]">
                <th className="px-6 py-3">Bowler</th>
                <th className="px-3 py-3 text-right">O</th>
                <th className="px-3 py-3 text-right">M</th>
                <th className="px-3 py-3 text-right">R</th>
                <th className="px-3 py-3 text-right">W</th>
                <th className="px-6 py-3 text-right">ECON</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07]">
              {inn.bowlers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-xs text-[#A3A3A3]">
                    No overs bowled yet.
                  </td>
                </tr>
              ) : (
                inn.bowlers.map((bw) => (
                  <tr key={bw.playerId} className={bw.isCurrent ? 'bg-[#FDE047]/[0.06]' : ''}>
                    <td className="px-6 py-3 font-bold text-white">
                      {bw.name}
                      {bw.isCurrent ? <span className="ml-1 text-[#FDE047]">•</span> : null}
                    </td>
                    <td className="tabular-nums px-3 py-3 text-right text-white/90">{bw.overs}</td>
                    <td className="tabular-nums px-3 py-3 text-right text-[#A3A3A3]">
                      {bw.maidens}
                    </td>
                    <td className="tabular-nums px-3 py-3 text-right text-[#A3A3A3]">{bw.runs}</td>
                    <td className="tabular-nums px-3 py-3 text-right font-black text-[#FDE047]">
                      {bw.wickets}
                    </td>
                    <td className="tabular-nums px-6 py-3 text-right text-white/85">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Partnerships & Fall of Wickets */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="glass-panel-dark p-6">
          <h3 className="text-xs font-black uppercase tracking-[0.14em] text-[#FDE047]">
            Partnerships
          </h3>
          <div className="mt-4 space-y-2.5">
            {inn.partnerships.length === 0 ? (
              <p className="text-xs text-[#A3A3A3]">No partnerships recorded yet.</p>
            ) : (
              inn.partnerships.map((p, idx) => (
                <div
                  key={`${p.batter1Id}-${p.batter2Id}-${idx}`}
                  className={cn(
                    'flex items-center justify-between rounded-2xl border px-4 py-2.5 text-xs',
                    p.isCurrent
                      ? 'border-[#FDE047]/40 bg-[#FDE047]/10'
                      : 'border-white/10 bg-white/[0.04]',
                  )}
                >
                  <span className="truncate font-semibold text-white">
                    {p.batter1Name.split(' ')[0]} & {p.batter2Name.split(' ')[0]}
                    {p.isCurrent ? ' (live)' : ''}
                  </span>
                  <span className="tabular-nums shrink-0 font-black text-[#FDE047]">
                    {p.runs} ({p.balls})
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-panel-dark p-6">
          <h3 className="text-xs font-black uppercase tracking-[0.14em] text-[#FDE047]">
            Fall of Wickets
          </h3>
          <div className="mt-4 flex flex-wrap gap-2">
            {inn.fallOfWickets.length === 0 ? (
              <p className="text-xs text-[#A3A3A3]">No wickets fallen yet.</p>
            ) : (
              inn.fallOfWickets.map((f) => (
                <span
                  key={f.seq}
                  className="tabular-nums rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-1.5 text-xs font-bold text-white"
                >
                  {f.score}-{f.wicketNumber}{' '}
                  <span className="text-[#FCA5A5]">
                    {f.playerName.split(' ')[0]} ({f.overs})
                  </span>
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
