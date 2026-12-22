'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Clock, Radio } from 'lucide-react';
import type { BallEvent, CommentaryItem } from '@krikbuzz/shared';
import { ballBadgeClasses, ballTokenLabel, cn } from '@/lib/utils';
import { formatIST, getBallHypeCallout } from '@/lib/india-cricket';

export function CommentaryFeed({
  balls,
  commentaryBySeq,
}: {
  balls: BallEvent[];
  commentaryBySeq: Record<number, CommentaryItem>;
}) {
  if (balls.length === 0) {
    return (
      <div className="glass-panel-dark p-10 text-center">
        <Radio className="mx-auto h-8 w-8 text-[#FDE047] animate-pulse" />
        <p className="mt-3 text-sm font-bold text-white">Waiting for the next delivery…</p>
        <p className="mt-1 text-xs text-[#A3A3A3]">
          The live simulator streams a ball every 3 seconds with asynchronous AI commentary.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3" aria-label="Ball-by-ball commentary feed" aria-live="polite">
      <AnimatePresence initial={false}>
        {balls.map((ball) => {
          const comm = commentaryBySeq[ball.seq];
          const status = comm?.generationStatus ?? 'pending';
          const hype = getBallHypeCallout(ball);

          return (
            <motion.article
              key={`${ball.matchId}-${ball.seq}`}
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                'flex items-start gap-4 rounded-[28px] border p-4 transition-colors',
                ball.wicket
                  ? 'border-[#EF4444]/45 bg-[#EF4444]/10 shadow-[0_0_24px_-12px_rgba(239,68,68,0.65)]'
                  : ball.batterRuns === 6
                    ? 'border-[#FDE047]/50 bg-[#FDE047]/10 shadow-[0_0_24px_-12px_rgba(253,224,71,0.55)]'
                    : ball.batterRuns === 4
                      ? 'border-[#22C55E]/40 bg-[#22C55E]/[0.08]'
                      : 'border-white/15 bg-white/[0.05]',
              )}
            >
              <div className="flex shrink-0 flex-col items-center gap-1">
                <span
                  className={cn(
                    'tabular-nums flex h-11 w-11 items-center justify-center rounded-full border text-sm font-black',
                    ballBadgeClasses({
                      wicket: ball.wicket,
                      batterRuns: ball.batterRuns,
                      extraType: ball.extraType,
                    }),
                  )}
                >
                  {ballTokenLabel(ball)}
                </span>
                <span className="tabular-nums text-[10px] font-bold text-[#A3A3A3]">
                  {ball.over}.{ball.ball}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-white">
                      {ball.bowlerName ?? 'Bowler'} to {ball.batterName ?? 'Batter'}
                      {ball.score ? (
                        <span className="tabular-nums ml-2 font-semibold text-[#FDE047]">
                          · {ball.score.runs}/{ball.score.wickets}
                        </span>
                      ) : null}
                    </p>
                    {hype.isBigMoment ? (
                      <span
                        className="rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#0A0A0A]"
                        style={{ backgroundColor: hype.accentColor }}
                      >
                        {hype.tag}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    {status === 'generated' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FDE047]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FDE047]">
                        <Sparkles className="h-3 w-3" />
                        AI ({comm?.provider ?? 'llm'})
                      </span>
                    ) : status === 'pending' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#60A5FA]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#BFDBFE]">
                        <Clock className="h-3 w-3" />
                        AI Pending
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                        Verified · AI Unavailable
                      </span>
                    )}
                    <span className="tabular-nums text-[10px] text-[#A3A3A3]">
                      {formatIST(ball.timestamp)}
                    </span>
                  </div>
                </div>

                <p className="mt-1.5 text-sm leading-relaxed text-white/90">
                  {comm?.commentary ||
                    (ball.wicket
                      ? `WICKET! ${ball.dismissedPlayerName ?? ball.batterName ?? 'Batter'} dismissed (${ball.wicketType?.replace('_', ' ') ?? 'out'}).`
                      : `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'} recorded${ball.extraType ? ` (${ball.extraType})` : ''}.`)}
                </p>
              </div>
            </motion.article>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
