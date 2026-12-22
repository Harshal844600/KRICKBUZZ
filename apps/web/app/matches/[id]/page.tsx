import { LiveMatchCentre } from '@/components/match/live-match-centre';

export default async function MatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LiveMatchCentre matchId={decodeURIComponent(id)} />;
}
