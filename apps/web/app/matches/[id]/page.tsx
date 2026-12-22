import { LiveMatchCentre } from '@/components/match/live-match-centre';
import { RealMatchCentre } from '@/components/match/real-match-centre';

export default async function MatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const decoded = decodeURIComponent(id);
  if (decoded.startsWith('rss:') || decoded.startsWith('real:')) {
    return <RealMatchCentre matchId={decoded} />;
  }
  return <LiveMatchCentre matchId={decoded} />;
}
