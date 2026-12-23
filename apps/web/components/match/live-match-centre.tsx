'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Radio, ClipboardList, Target, Trophy, BarChart3, Sparkles, MessageSquare, Crosshair, X, Loader2, Gamepad2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { useAuthStore } from '@/stores/auth-store';
import { api } from '@/lib/api';
import { Scoreboard } from './scoreboard';
import { RealMatchCentre } from './real-match-centre';
import { T20ScoresHub } from './t20-scores-hub';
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
import { Button } from '@/components/ui/button';
import { cn, isBackendConfigured } from '@/lib/utils';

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
  const [fallbackMode, setFallbackMode] = useState<boolean>(false);

  // If the WebSocket API isn't configured (e.g. Vercel standalone) or hasn't hydrated in 3.5s,
  // seamlessly switch /live to real live cricket scores & Match Centre — never show a black skeleton!
  useEffect(() => {
    if (bucket?.scoreboard) {
      setFallbackMode(false);
      return;
    }
    if (!isBackendConfigured() || bucket?.connectionState === 'offline') {
      setFallbackMode(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setFallbackMode(true);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [bucket?.scoreboard, bucket?.connectionState]);

  const realMatchesQuery = useQuery({
    queryKey: ['matches'],
    queryFn: () => api.listMatches(),
    enabled: !bucket?.scoreboard && fallbackMode,
    refetchInterval: 60_000,
  });

  if (!bucket?.scoreboard) {
    if (fallbackMode) {
      const realMatches = (realMatchesQuery.data?.matches ?? []).filter(
        (m) => m.id.startsWith('real:') || m.id.startsWith('rss:'),
      );
      const topReal =
        realMatches.find((m) => m.status === 'live') ??
        realMatches.find((m) => m.id.startsWith('real:')) ??
        realMatches[0];

      if (topReal) {
        return <RealMatchCentre matchId={topReal.id} />;
      }

      if (!realMatchesQuery.isLoading) {
        return (
          <div className="mx-auto max-w-6xl space-y-6 px-4 pb-28 pt-28 md:px-6 md:pt-36">
            <T20ScoresHub heading="LIVE RIGHT NOW." showSetupBanner />
          </div>
        );
      }
    }

    return (
      <div className="mx-auto flex min-h-[70dvh] max-w-3xl items-center justify-center px-4 pb-28 pt-28 md:px-6 md:pt-36">
        <div className="w-full rounded-[32px] border border-[#FDE047]/35 bg-[#141414] p-8 text-center shadow-glass">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FDE047] text-[#0A0A0A]">
            <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
          </span>
          <p className="mt-4 text-[11px] font-black uppercase tracking-[0.18em] text-[#FDE047]">
            Live Arena
          </p>
          <h1 className="mt-1.5 text-2xl font-black uppercase tracking-tight text-white">
            Loading live cricket scores…
          </h1>
          <p className="mt-2 text-xs text-[#A3A3A3]">
            Syncing real-time scores from our live feed and WebSocket arena.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild size="sm">
              <Link href="/matches">All Live Matches</Link>
            </Button>
            <Button asChild size="sm" variant="glass">
              <Link href="/play">
                <Gamepad2 className="h-3.5 w-3.5" /> Play Super Over
              </Link>
            </Button>
          </div>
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
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Match centre sections"
          className="no-scrollbar flex w-full snap-x items-center gap-1.5 overflow-x-auto rounded-full border border-white/15 bg-white/[0.06] p-1.5 backdrop-blur-xl sm:w-auto"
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
                  'inline-flex min-h-[38px] shrink-0 snap-start items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider transition',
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
      <div className="grid min-w-0 gap-6 lg:grid-cols-[1.65fr_1fr] lg:items-start">
        <div className="min-w-0 space-y-6">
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

        <aside className="hidden space-y-6 lg:sticky lg:top-24 lg:block">
          <FanChat matchId={matchId} messages={bucket.chat} />
          {tab !== 'predictions' ? (
            <PredictionPanel matchId={matchId} scoreboard={bucket.scoreboard} />
          ) : null}
        </aside>
      </div>

      {/* True Mobile Bottom-Sheet Live Chat Drawer */}
      <AnimatePresence>
        {mobileChatOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setMobileChatOpen(false)}
            className="fixed inset-0 z-[80] flex items-end bg-black/70 backdrop-blur-sm lg:hidden"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded-t-[32px] border-t border-white/20 bg-[#111111] px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2.5 shadow-glass"
            >
              <div className="mb-2 flex items-center justify-between px-2">
                <div className="mx-auto h-1 w-12 rounded-full bg-white/20" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setMobileChatOpen(false)}
                  aria-label="Close fan chat drawer"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <FanChat matchId={matchId} messages={bucket.chat} />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Floating mobile quick-chat pill (clears safe-area + bottom nav) */}
      {!mobileChatOpen ? (
        <button
          type="button"
          onClick={() => setMobileChatOpen(true)}
          aria-label="Open live fan chat"
          className="fixed bottom-[calc(5.1rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex items-center gap-2 rounded-full border-2 border-[#0A0A0A] bg-[#FDE047] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#0A0A0A] shadow-cyber lg:hidden"
        >
          <MessageSquare className="h-4 w-4" />
          <span>Live Chat</span>
        </button>
      ) : null}
    </div>
  );
}
