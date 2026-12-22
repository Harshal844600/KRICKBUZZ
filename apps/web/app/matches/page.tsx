'use client';

import { T20ScoresHub } from '@/components/match/t20-scores-hub';
import { useMatchSocket } from '@/hooks/useMatchSocket';

export default function MatchesPage() {
  useMatchSocket('demo');
  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-28 md:px-6 md:pt-36">
      <T20ScoresHub heading="LIVE T20 SCORES & SCHEDULE." showSetupBanner />
    </div>
  );
}
