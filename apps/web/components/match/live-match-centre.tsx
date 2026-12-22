'use client';

import { useState } from 'react';
import { Radio, ClipboardList, Target, Trophy, BarChart3, Sparkles, MessageSquare, Crosshair } from 'lucide-react';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { useAuthStore } from '@/stores/auth-store';
import { Scoreboard } from './scoreboard';
import { CommentaryFeed } from './commentary-feed';
import { ScorecardView } from './scorecard-view';
import { AnalyticsCharts } from './analytics-charts';
import { PitchTracker } from './pitch-tracker';
import { CrowdPulseBar } from './crowd-pulse';
import { MomentCelebration } from './moment-celebration';
import { OverTimeline } from './over-timeline';
import { PlayerSpotlight } from './player-spotlight';
import { ShareScorecardButton } from './match-snapshot';
import { PredictionPanel } from '@/components/predictions/prediction-panel';
import { LeaderboardView } from '@/components/leaderboard/leaderboard-view';
import { FanChat } from '@/components/chat/fan-chat';
import { AskTheMatch } from '@/components/ask/ask-the-match';
import { Skeleton } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type TabKey = 'commentary' | 'pitch' | 'scorecard' | 'predictions' | 'analytics' | 'leaderboard' | 'ask';

const TABS: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'commentary', label: 'Ball Feed', icon: Radio },
  { key: 'pitch', label: 'Pitch & Field', icon: Crosshair },
  { key: 'scorecard', label: 'Scorecard', icon: ClipboardList },
  { key: 'predictions', label: 'Predictions', icon: Target },
  { key: 'leaderboard', label: 'Rankings', icon: Trophy },
  { key: 'analytics', label: 'Analytics', icon: BarChart3 },
  { key: 'ask', label: 'Ask AI', icon: Sparkles },
];

export function LiveMatchCentre({ matchId }: { matchId: string }) {
  useMatchSocket(matchId);
  const bucket = useLiveMatchStore((s) => s.matches[matchId]);
  const user = useAuthStore((s) => s.user);
  const [tab, setTab] = useState<TabKey>('commentary');
  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  if (!bucket?.scoreboard) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 pb-28 pt-28 md:px-6 md:pt-36">
        <Skeleton className="h-64 w-full rounded-[32px]" />
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Skeleton className="h-96 w-full rounded-[32px]" />
          <Skeleton className="h-96 w-full rounded-[32px]" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 pb-28 pt-28 md:px-6 md:pt-36">
      <MomentCelebration latestLiveBall={bucket.latestLiveBall} />

      <Scoreboard
        scoreboard={bucket.scoreboard}
        recentBalls={bucket.balls}
        connectionState={bucket.connectionState}
        lastSystemNotice={bucket.lastSystemNotice}
      />

      {/* Interactive Cricket Reactions & Audio Toggle */}
      <CrowdPulseBar />

      {/* Orange Cap / Purple Cap / Live Partnership Spotlight */}
      <PlayerSpotlight scoreboard={bucket.scoreboard} />

      {/* Over-by-Over Winning Bucket Story Strip */}
      <OverTimeline scoreboard={bucket.scoreboard} />

      {/* Tab Navigation + Shareable Scorecard Poster */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Match centre sections"
          className="flex items-center gap-1.5 overflow-x-auto rounded-full border border-white/15 bg-white/[0.06] p-1.5 backdrop-blur-xl"
        >
          {TABS.map(({ key, label, icon: Icon }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(key)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider transition',
                  active
                    ? 'bg-[#FDE047] text-[#0A0A0A]'
                    : 'text-white/75 hover:bg-white/10 hover:text-white',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <ShareScorecardButton scoreboard={bucket.scoreboard} />
          <button
            type="button"
            onClick={() => setMobileChatOpen((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white lg:hidden"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#FDE047]" />
            <span>{mobileChatOpen ? 'Hide Chat' : 'Fan Chat'}</span>
          </button>
        </div>
      </div>

      {/* Main Content + Sticky Fan Chat Sidebar */}
      <div className="grid gap-6 lg:grid-cols-[1.65fr_1fr] lg:items-start">
        <div className="space-y-6">
          {tab === 'commentary' ? (
            <>
              <PitchTracker balls={bucket.balls} />
              <CommentaryFeed
                balls={bucket.balls}
                commentaryBySeq={bucket.commentaryBySeq}
              />
            </>
          ) : null}
          {tab === 'pitch' ? <PitchTracker balls={bucket.balls} /> : null}
          {tab === 'scorecard' ? <ScorecardView scoreboard={bucket.scoreboard} /> : null}
          {tab === 'predictions' ? (
            <PredictionPanel matchId={matchId} scoreboard={bucket.scoreboard} />
          ) : null}
          {tab === 'leaderboard' ? (
            <LeaderboardView entries={bucket.leaderboard} highlightUserId={user?.id} />
          ) : null}
          {tab === 'analytics' ? (
            <AnalyticsCharts scoreboard={bucket.scoreboard} summaries={bucket.summaries} />
          ) : null}
          {tab === 'ask' ? <AskTheMatch matchId={matchId} /> : null}
        </div>

        <aside
          className={cn(
            'space-y-6 lg:sticky lg:top-24',
            mobileChatOpen ? 'block' : 'hidden lg:block',
          )}
        >
          <FanChat matchId={matchId} messages={bucket.chat} />
          {tab !== 'predictions' ? (
            <PredictionPanel matchId={matchId} scoreboard={bucket.scoreboard} />
          ) : null}
        </aside>
      </div>

      {/* Floating mobile quick-chat pill */}
      {!mobileChatOpen ? (
        <button
          type="button"
          onClick={() => setMobileChatOpen(true)}
          aria-label="Open live fan chat"
          className="fixed bottom-20 right-4 z-40 inline-flex items-center gap-2 rounded-full border-2 border-[#0A0A0A] bg-[#FDE047] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#0A0A0A] shadow-cyber lg:hidden"
        >
          <MessageSquare className="h-4 w-4" />
          <span>Live Chat</span>
        </button>
      ) : null}
    </div>
  );
}
