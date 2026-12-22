'use client';

import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { useAuthStore } from '@/stores/auth-store';
import { LeaderboardView } from '@/components/leaderboard/leaderboard-view';

export default function LeaderboardPage() {
  useMatchSocket('demo');
  const entries = useLiveMatchStore((s) => s.matches['demo']?.leaderboard ?? []);
  const user = useAuthStore((s) => s.user);

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 pb-28 pt-28 md:px-6 md:pt-36">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
          Live Standings
        </p>
        <h1 className="mt-2 text-4xl font-black uppercase tracking-tight sm:text-5xl">
          LEADERBOARD.
        </h1>
        <p className="mt-2 text-sm text-[#A3A3A3]">
          Rankings refresh automatically as soon as each over finishes and predictions are scored.
        </p>
      </div>
      <LeaderboardView entries={entries} highlightUserId={user?.id} />
    </div>
  );
}
