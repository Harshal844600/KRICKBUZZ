'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getBucketForRuns, type MatchScoreboard } from '@krikbuzz/shared';
import { cn } from '@/lib/utils';

export function OverTimeline({ scoreboard }: { scoreboard: MatchScoreboard }) {
  const inn =
    scoreboard.innings.find((i) => i.inningsNumber === scoreboard.currentInningsNumber) ??
    scoreboard.innings[scoreboard.innings.length - 1];
  const [selectedOver, setSelectedOver] = useState<number | null>(null);

  if (!inn || inn.oversBreakdown.length === 0) return null;

  const activeDetail =
    selectedOver !== null
      ? inn.oversBreakdown.find((o) => o.overNumber === selectedOver) ?? null
      : inn.oversBreakdown[inn.oversBreakdown.length - 1] ?? null;

  return (
    <section aria-label="Over by over timeline" className="glass-panel-dark p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#FDE047]">
          Over-by-Over Story · Inn {inn.inningsNumber} ({inn.battingTeamShort})
        </p>
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
          Tap an over to see winning prediction bucket
        </span>
      </div>

      <div className="no-scrollbar mt-3.5 flex snap-x gap-2.5 overflow-x-auto pb-1.5">
        {inn.oversBreakdown.map((ov) => {
          const isSelected = activeDetail?.overNumber === ov.overNumber;
          const bucket = getBucketForRuns(ov.runs);
          return (
            <button
              key={ov.overNumber}
              type="button"
              onClick={() => setSelectedOver(ov.overNumber)}
              className={cn(
                'min-w-[116px] shrink-0 rounded-2xl border p-3 text-left transition',
                isSelected
                  ? 'border-[#FDE047] bg-[#FDE047]/15'
                  : 'border-white/10 bg-white/[0.04] hover:border-white/30',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#A3A3A3]">
                  OV {ov.overNumber}
                </span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[9px] font-black',
                    ov.isComplete
                      ? 'bg-[#22C55E]/20 text-[#86EFAC]'
                      : 'bg-[#FDE047]/20 text-[#FDE047]',
                  )}
                >
                  {ov.isComplete ? bucket : 'LIVE'}
                </span>
              </div>
              <p className="tabular-nums mt-1 text-lg font-black text-white">
                {ov.runs}
                <span className="text-xs font-bold text-[#EF4444]">
                  {ov.wickets > 0 ? ` · ${ov.wickets}W` : ''}
                </span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {ov.balls.slice(0, 8).map((tok, i) => (
                  <span
                    key={i}
                    className={cn(
                      'inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[9px] font-black',
                      tok.includes('W')
                        ? 'bg-[#EF4444] text-white'
                        : tok === '6'
                          ? 'bg-[#FDE047] text-[#0A0A0A]'
                          : tok === '4'
                            ? 'bg-[#22C55E] text-[#0A0A0A]'
                            : tok.includes('Wd') || tok.includes('Nb')
                              ? 'bg-[#F59E0B]/30 text-[#FDE047]'
                              : 'bg-white/10 text-white/80',
                    )}
                  >
                    {tok}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {activeDetail ? (
          <motion.div
            key={`${inn.inningsNumber}-${activeDetail.overNumber}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-black text-[#FDE047]">Over {activeDetail.overNumber}</span>
              <span className="font-semibold text-white">{activeDetail.bowlerName}</span>
              <span className="tabular-nums text-[#A3A3A3]">
                {activeDetail.runs} runs · {activeDetail.wickets} wicket
                {activeDetail.wickets === 1 ? '' : 's'} · Total {activeDetail.cumulativeRuns}/
                {activeDetail.cumulativeWickets}
              </span>
            </div>
            <span className="rounded-full bg-[#FDE047]/15 px-2.5 py-0.5 text-[10px] font-black uppercase text-[#FDE047]">
              Bucket: {getBucketForRuns(activeDetail.runs)}
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
