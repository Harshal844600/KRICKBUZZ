import { LiveMatchCentre } from '@/components/match/live-match-centre';
import { loadLiveMatchesForSsr } from '@/lib/live-matches-loader';

export const dynamic = 'force-dynamic';

export default async function LiveArenaPage() {
  const initial = await loadLiveMatchesForSsr();
  return (
    <LiveMatchCentre
      matchId="demo"
      initialMatches={initial.matches}
      initialSource={initial.source}
      initialUpdatedAt={initial.updatedAt}
    />
  );
}
