'use client';

import { motion } from 'framer-motion';
import { Trophy, Crown, Medal } from 'lucide-react';
import type { LeaderboardEntry } from '@krikbuzz/shared';
import { cn } from '@/lib/utils';

export function LeaderboardView({
  entries,
  highlightUserId,
}: {
  entries: LeaderboardEntry[];
  highlightUserId?: string | null;
}) {
  if (entries.length === 0) {
    return (
      <div className="glass-panel-dark p-12 text-center">
        <Trophy className="mx-auto h-10 w-10 text-[#FDE047]" />
        <p className="mt-4 text-base font-black text-white">Leaderboard is wide open</p>
        <p className="mt-1 text-xs text-[#A3A3A3]">
          Call the next over in the live match arena to claim the #1 Cyber Yellow crown.
        </p>
      </div>
    );
  }

  const top3 = entries.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Top 3 Podium */}
      <div className="grid gap-4 sm:grid-cols-3">
        {top3.map((entry, idx) => {
          const isFirst = idx === 0;
          const Icon = idx === 0 ? Crown : Medal;
          return (
            <motion.div
              key={entry.userId}
              layout
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                'rounded-[32px] border p-6 text-center',
                isFirst
                  ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A] shadow-cyber'
                  : 'border-white/20 bg-white/[0.08] text-white backdrop-blur-xl',
              )}
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#0A0A0A]/15">
                <Icon
                  className={cn('h-6 w-6', isFirst ? 'text-[#0A0A0A]' : 'text-[#FDE047]')}
                />
              </div>
              <p
                className={cn(
                  'mt-3 text-[10px] font-black uppercase tracking-[0.18em]',
                  isFirst ? 'text-[#0A0A0A]/70' : 'text-[#FDE047]',
                )}
              >
                Rank #{entry.rank} · {idx === 0 ? 'Match Boss' : idx === 1 ? 'Pitch Pundit' : 'Superfan'}
              </p>
              <p className="mt-1 truncate text-lg font-black">{entry.username}</p>
              <p className="tabular-nums mt-2 text-4xl font-black">{entry.totalPoints}</p>
              <p
                className={cn(
                  'text-[10px] font-bold uppercase tracking-wider',
                  isFirst ? 'text-[#0A0A0A]/75' : 'text-[#A3A3A3]',
                )}
              >
                PTS · {entry.accuracyPercent}% ACC
              </p>
            </motion.div>
          );
        })}
      </div>

      {/* Full Rankings Table */}
      <div className="glass-panel-dark overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-[0.14em] text-[#A3A3A3]">
                <th className="px-6 py-3.5">Rank</th>
                <th className="px-4 py-3.5">Fan</th>
                <th className="px-4 py-3.5 text-right">Points</th>
                <th className="px-4 py-3.5 text-right">Exact</th>
                <th className="px-4 py-3.5 text-right">Calls</th>
                <th className="px-6 py-3.5 text-right">Accuracy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07]">
              {entries.map((entry) => {
                const isMe = highlightUserId && entry.userId === highlightUserId;
                return (
                  <tr
                    key={entry.userId}
                    className={cn(
                      'transition-colors hover:bg-white/[0.04]',
                      isMe ? 'bg-[#FDE047]/10' : '',
                    )}
                  >
                    <td className="tabular-nums px-6 py-3.5 font-black text-[#FDE047]">
                      #{entry.rank}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-black text-[#FDE047]">
                          {entry.username.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="font-bold text-white">
                          {entry.username}
                          {isMe ? (
                            <span className="ml-2 rounded-full bg-[#FDE047] px-2 py-0.5 text-[9px] font-black uppercase text-[#0A0A0A]">
                              You
                            </span>
                          ) : null}
                        </span>
                      </div>
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-right font-black text-white">
                      {entry.totalPoints}
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-right text-[#22C55E] font-semibold">
                      {entry.correctPredictions}
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-right text-[#A3A3A3]">
                      {entry.totalPredictions}
                    </td>
                    <td className="tabular-nums px-6 py-3.5 text-right font-bold text-[#FDE047]">
                      {entry.accuracyPercent.toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
