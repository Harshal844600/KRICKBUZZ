'use client';

import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { Scoreboard } from '@/components/match/scoreboard';
import { AskTheMatch } from '@/components/ask/ask-the-match';

export default function AskPage() {
  useMatchSocket('demo');
  const demo = useLiveMatchStore((s) => s.matches['demo']);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pb-28 pt-28 md:px-6 md:pt-36">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
          Grounded Cricket Intelligence
        </p>
        <h1 className="mt-2 text-4xl font-black uppercase tracking-tight sm:text-5xl">
          ASK THE MATCH.
        </h1>
        <p className="mt-2 text-sm text-[#A3A3A3]">
          Your intelligent cricket companion. Voice or text — backed strictly by live database statistics.
        </p>
      </div>
      {demo?.scoreboard ? (
        <Scoreboard
          scoreboard={demo.scoreboard}
          recentBalls={demo.balls}
          connectionState={demo.connectionState}
          compact
        />
      ) : null}
      <AskTheMatch matchId="demo" />
    </div>
  );
}
