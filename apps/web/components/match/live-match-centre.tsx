'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Radio, ClipboardList, Target, Trophy, BarChart3, Sparkles, MessageSquare, Crosshair, X, Gamepad2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { useAuthStore } from '@/stores/auth-store';
import { Scoreboard } from './scoreboard';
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

export function LiveMatchCentre({
  matchId,
  initialMatches,
  initialSource,
  initialUpdatedAt,
}: {
  matchId: string;
  initialMatches?: import('@krikbuzz/shared').MatchListItem[];
  initialSource?: 'cricketdata_api' | 'espncricinfo_rss' | 'none';
  initialUpdatedAt?: string | null;
}) {
  useMatchSocket(matchId);
  const bucket = useLiveMatchStore((s) => s.matches[matchId]);
  const user = useAuthStore((s) => s.user);
  const [tab, setTab] = useState<TabKey>('commentary');
  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  // Immediately show real live cricket content on byte 1 (SSR!) whenever WebSocket scoreboard isn't hydrated yet —
  // never render a black screen or lonely dark spinner box.
  if (!bucket?.scoreboard) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 pb-28 pt-28 md:px-6 md:pt-36">
        {/* High-contrast Cyber Yellow Live Arena Hero (always visible immediately, even before JS/WS/APIs finish) */}
        <section
          aria-label="Live Cricket Arena"
          className="relative overflow-hidden rounded-[32px] bg-[#FDE047] p-6 text-[#0A0A0A] shadow-cyber sm:p-8 md:p-10"
        >
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/30 blur-2xl" />
          <div className="relative flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-[#FDE047]">
                <Radio className="h-3 w-3 animate-pulse" />
                Live Matchday Arena
              </span>
              <h1 className="mt-3 text-4xl font-black uppercase leading-[0.95] tracking-tight sm:text-5xl md:text-6xl">
                LIVE CRICKET.
                <br />
                RIGHT NOW.
              </h1>
              <p className="mt-3 text-sm font-semibold text-[#0A0A0A]/80 sm:text-base">
                Real-time scores, verified batting &amp; bowling scorecards, moderated fan chat, and grounded Ask AI.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/chat"
                className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] px-5 py-3 text-xs font-black uppercase tracking-wider text-[#FDE047] transition hover:bg-[#1F1F1F]"
              >
                <MessageSquare className="h-4 w-4" />
                Fan Chat
              </Link>
              <Link
                href="/play"
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#0A0A0A] bg-transparent px-5 py-3 text-xs font-black uppercase tracking-wider text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10"
              >
                <Gamepad2 className="h-4 w-4" />
                Play Super Over
              </Link>
              <Link
                href="/ask"
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#0A0A0A] bg-transparent px-5 py-3 text-xs font-black uppercase tracking-wider text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10"
              >
                <Sparkles className="h-4 w-4" />
                Ask AI
              </Link>
            </div>
          </div>
        </section>

        {/* Live Match Cards & Embedded Inline Scorecard (hydrated immediately from SSR!) */}
        <T20ScoresHub
          compact={false}
          heading="LIVE SCORES & SCORECARDS."
          showSetupBanner
          initialMatches={initialMatches}
          initialSource={initialSource}
          initialUpdatedAt={initialUpdatedAt}
        />

        {/* Always-Visible Interactive Fan Zone Strip */}
        <section className="grid gap-4 md:grid-cols-3">
          <Link
            href="/chat"
            className="group rounded-[28px] border border-[#FDE047]/35 bg-[#171717] p-6 transition hover:border-[#FDE047] hover:bg-[#1F1F1F]"
          >
            <MessageSquare className="h-6 w-6 text-[#FDE047]" />
            <h2 className="mt-3 text-lg font-black uppercase text-white">Live Fan Chat</h2>
            <p className="mt-1 text-xs text-[#A3A3A3]">
              Real-time stadium banter across phones and desktop powered by Supabase Realtime.
            </p>
            <span className="mt-4 inline-block text-[11px] font-black uppercase tracking-wider text-[#FDE047]">
              Join the Stand →
            </span>
          </Link>

          <Link
            href="/ask"
            className="group rounded-[28px] border border-[#22C55E]/35 bg-[#171717] p-6 transition hover:border-[#22C55E] hover:bg-[#1F1F1F]"
          >
            <Sparkles className="h-6 w-6 text-[#22C55E]" />
            <h2 className="mt-3 text-lg font-black uppercase text-white">Ask the Match AI</h2>
            <p className="mt-1 text-xs text-[#A3A3A3]">
              Ask about live scores, results, and fixtures — strictly grounded in verified match feeds.
            </p>
            <span className="mt-4 inline-block text-[11px] font-black uppercase tracking-wider text-[#86EFAC]">
              Ask Now →
            </span>
          </Link>

          <Link
            href="/play"
            className="group rounded-[28px] border border-[#60A5FA]/35 bg-[#171717] p-6 transition hover:border-[#60A5FA] hover:bg-[#1F1F1F]"
          >
            <Gamepad2 className="h-6 w-6 text-[#60A5FA]" />
            <h2 className="mt-3 text-lg font-black uppercase text-white">Super Over Arcade</h2>
            <p className="mt-1 text-xs text-[#A3A3A3]">
              Real ball-physics batting mini-game plus Cricket IQ trivia right in your browser.
            </p>
            <span className="mt-4 inline-block text-[11px] font-black uppercase tracking-wider text-[#93C5FD]">
              Play Now →
            </span>
          </Link>
        </section>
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
