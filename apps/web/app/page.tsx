'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Radio,
  Sparkles,
  Target,
  ShieldCheck,
  Zap,
  MessageSquare,
  Trophy,
  Cpu,
} from 'lucide-react';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { Button } from '@/components/ui/button';
import { Scoreboard } from '@/components/match/scoreboard';
import { AskTheMatch } from '@/components/ask/ask-the-match';
import { HeroPitchInteractive } from '@/components/landing/hero-pitch-interactive';
import { T20ScoresHub } from '@/components/match/t20-scores-hub';
import { CricketTrivia } from '@/components/arcade/cricket-trivia';

const EASE = [0.22, 1, 0.36, 1] as const;

export default function HomePage() {
  useMatchSocket('demo');
  const demo = useLiveMatchStore((s) => s.matches['demo']);
  const activeInn =
    demo?.scoreboard?.innings.find(
      (i) => i.inningsNumber === demo.scoreboard?.currentInningsNumber,
    ) ?? demo?.scoreboard?.innings[0];

  return (
    <div className="bg-[#0A0A0A] text-white">
      {/* ================================================================= */}
      {/* HYPER-SATURATED CYBER YELLOW LIQUID HERO                          */}
      {/* ================================================================= */}
      <section className="pitch-stripes relative overflow-hidden bg-[#FDE047] pb-28 pt-28 text-[#0A0A0A] md:pb-40 md:pt-40">
        {/* Organic animated liquid shapes */}
        <div
          aria-hidden="true"
          className="liquid-blob pointer-events-none absolute -right-28 top-10 h-96 w-96 bg-[#0A0A0A]/[0.07] animate-float"
        />
        <div
          aria-hidden="true"
          className="liquid-blob pointer-events-none absolute -left-24 bottom-12 h-72 w-72 bg-white/40 animate-float"
          style={{ animationDelay: '1.5s' }}
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 lg:grid-cols-[1.2fr_1fr]">
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: EASE }}
          >
            <span className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] px-4 py-2 text-[11px] font-black uppercase tracking-[0.18em] text-[#FDE047]">
              <span className="h-2 w-2 rounded-full bg-[#EF4444] animate-pulse-live" />
              India&apos;s Live Cricket Arena · IST
            </span>

            <h1 className="mt-6 text-[56px] font-black uppercase leading-[0.92] tracking-[-0.045em] text-[#0A0A0A] sm:text-[76px] lg:text-[92px]">
              CRICKET.
              <br />
              WITHOUT
              <br />
              THE WAIT.
            </h1>

            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#0A0A0A]/20 bg-[#0A0A0A]/[0.06] px-4 py-1.5 text-xs font-black uppercase tracking-[0.16em] text-[#0A0A0A]">
              Har Ball. Har Six. Har Fan.
            </p>

            <p className="mt-4 max-w-lg text-base font-semibold leading-relaxed text-[#0A0A0A]/80 sm:text-lg">
              Every ball, every chauka, every chakka, every prediction — streamed with
              stadium-night energy from Mumbai to Bengaluru in real time.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Button asChild variant="onyx" size="lg">
                <Link href="/live">
                  ENTER LIVE ARENA
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="ghost"
                className="border-2 border-[#0A0A0A] text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#FDE047]"
              >
                <Link href="/matches">EXPLORE MATCHES</Link>
              </Button>
            </div>
          </motion.div>

          {/* Overlapping Floating Live Score Card */}
          <motion.div
            initial={{ opacity: 0, y: 36, rotate: 1 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ duration: 0.7, delay: 0.12, ease: EASE }}
            className="relative"
          >
            <div className="rounded-[40px] border-2 border-[#0A0A0A] bg-[#0A0A0A] p-6 text-white shadow-[0_32px_80px_-20px_rgba(10,10,10,0.65)] md:p-8">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EF4444]/20 px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-[#FCA5A5]">
                  <span className="h-2 w-2 rounded-full bg-[#EF4444] animate-pulse-live" />
                  Demo Match Live
                </span>
                <span className="tabular-nums text-[10px] font-bold uppercase tracking-[0.16em] text-[#FDE047]">
                  Seq #{demo?.scoreboard?.lastSeq ?? 0}
                </span>
              </div>

              <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.16em] text-[#A3A3A3]">
                {activeInn?.battingTeamName ?? 'Mumbai Mavericks'}
              </p>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="tabular-nums text-6xl font-black tracking-tight sm:text-7xl">
                  {activeInn?.runs ?? 0}
                  <span className="text-[#FDE047]">/{activeInn?.wickets ?? 0}</span>
                </span>
                <span className="tabular-nums text-xl font-bold text-white/75">
                  ({activeInn?.overs ?? '0.0'})
                </span>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-white/[0.07] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    CRR
                  </p>
                  <p className="tabular-nums mt-0.5 text-xl font-black text-[#FDE047]">
                    {activeInn?.runRate.toFixed(2) ?? '0.00'}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/[0.07] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    Cycle
                  </p>
                  <p className="tabular-nums mt-0.5 text-xl font-black text-white">
                    #{demo?.scoreboard?.cycle ?? 1}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/[0.07] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    Feed
                  </p>
                  <p className="mt-0.5 text-sm font-black uppercase text-[#22C55E]">
                    {demo?.connectionState === 'live' ? 'WS Live' : 'Syncing'}
                  </p>
                </div>
              </div>

              <Link
                href="/live"
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#FDE047] py-3 text-xs font-black uppercase tracking-[0.16em] text-[#0A0A0A] transition hover:bg-[#FEF08A]"
              >
                Watch Ball-by-Ball <ArrowRight className="h-3.5 w-3.5" />
              </Link>

              <HeroPitchInteractive />
            </div>

            {/* Floating mini pill */}
            <div className="absolute -bottom-5 -left-4 hidden items-center gap-2 rounded-full border border-white/20 bg-[#171717] px-4 py-2.5 text-xs font-extrabold text-white shadow-glass sm:flex animate-float">
              <Zap className="h-4 w-4 text-[#FDE047]" />
              <span>Every 3s · Replay Safe</span>
            </div>
          </motion.div>
        </div>

        {/* Organic liquid curved wave transition into Deep Onyx */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-0 h-16 w-full text-[#0A0A0A] md:h-28"
        >
          <path
            fill="currentColor"
            d="M0,48 C240,120 480,0 720,64 C960,128 1200,16 1440,56 L1440,120 L0,120 Z"
          />
        </svg>
      </section>

      {/* ================================================================= */}
      {/* INDIAN STADIUM CITIES STRIP                                       */}
      {/* ================================================================= */}
      <section className="mx-auto max-w-6xl px-6 pb-8 pt-6">
        <div className="tricolor-hairline mb-6 h-[2px] w-full rounded-full opacity-60" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { city: 'Mumbai', club: 'Mavericks', tag: 'Wankhede Vibes', color: '#FDE047' },
            { city: 'Bengaluru', club: 'Blaze', tag: 'Chinnaswamy Roar', color: '#EF4444' },
            { city: 'Chennai', club: 'Chargers', tag: 'Whistle Arena', color: '#FACC15' },
            { city: 'Kolkata', club: 'Kings', tag: 'Eden Nights', color: '#A855F7' },
            { city: 'Delhi', club: 'Dynamos', tag: 'Capital Blitz', color: '#60A5FA' },
            { city: 'Hyderabad', club: 'Hawks', tag: 'Deccan Thunder', color: '#F97316' },
          ].map((hub) => (
            <Link
              key={hub.city}
              href="/matches"
              className="group rounded-3xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-[#FDE047]/50 hover:bg-white/[0.08]"
            >
              <span
                className="block h-2 w-8 rounded-full transition-all group-hover:w-12"
                style={{ backgroundColor: hub.color }}
              />
              <p className="mt-3 text-sm font-black uppercase tracking-tight text-white">
                {hub.city}
              </p>
              <p className="text-[11px] font-bold text-[#FDE047]">{hub.club}</p>
              <p className="mt-0.5 text-[10px] text-[#A3A3A3]">{hub.tag}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* ================================================================= */}
      {/* LIVE T20 SCORES & UPCOMING FIXTURES HUB                           */}
      {/* ================================================================= */}
      <section className="mx-auto max-w-6xl px-6 py-10 md:py-14">
        <T20ScoresHub compact />
      </section>

      {/* ================================================================= */}
      {/* LIVE MATCH PREVIEW                                                */}
      {/* ================================================================= */}
      <section className="mx-auto max-w-6xl px-6 py-16 md:py-24">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
              Streaming Right Now
            </p>
            <h2 className="mt-2 text-3xl font-black uppercase tracking-tight sm:text-5xl">
              LIVE ARENA PREVIEW.
            </h2>
          </div>
          <Button asChild variant="outline">
            <Link href="/live">Open Full Match Centre</Link>
          </Button>
        </div>

        {demo?.scoreboard ? (
          <Scoreboard
            scoreboard={demo.scoreboard}
            recentBalls={demo.balls}
            connectionState={demo.connectionState}
            compact
          />
        ) : (
          <div className="glass-panel-dark p-10 text-center text-sm text-[#A3A3A3]">
            Connecting to the live demo match stream…
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* WHY KRIKBUZZ LIVE — ASYMMETRIC BENTO                              */}
      {/* ================================================================= */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <div className="mb-10 max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            Built Like Real Infrastructure
          </p>
          <h2 className="mt-2 text-3xl font-black uppercase tracking-tight sm:text-5xl">
            EVERY BALL. ZERO RACE CONDITIONS.
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              icon: Radio,
              title: 'Watermark Replay-to-Live',
              body: 'Reconnect from any sequence number. Redis subscription + PostgreSQL watermark handoff guarantees ordered, duplicate-free delivery.',
              accent: 'bg-[#FDE047] text-[#0A0A0A]',
            },
            {
              icon: Target,
              title: 'Atomic Over Predictions',
              body: 'Row-level locking guarantees zero race between your prediction and the first ball of the over. 10 pts exact, 3 pts adjacent.',
              accent: 'glass-panel-dark text-white',
            },
            {
              icon: Cpu,
              title: 'Non-Blocking AI Commentary',
              body: 'Persist first, broadcast instantly, then queue LLM commentary asynchronously so live scores never stall behind AI latency.',
              accent: 'glass-panel-dark text-white',
            },
            {
              icon: ShieldCheck,
              title: 'Moderated Fan Arenas',
              body: 'Distributed 5-per-10s rate limits plus deterministic & AI moderation block harassment and spam with HTTP 422 before broadcast.',
              accent: 'glass-panel-dark text-white',
            },
            {
              icon: Sparkles,
              title: 'Grounded Ask the Match',
              body: 'Every answer resolves intent against persisted SQL delivery data first and validates every number before replying.',
              accent: 'glass-panel-dark text-white',
            },
            {
              icon: Trophy,
              title: 'Competitive Leaderboard',
              body: 'Live rankings with deterministic tie-breakers across points, exact calls, accuracy, and total predictions.',
              accent: 'glass-panel-dark text-white',
            },
          ].map(({ icon: Icon, title, body, accent }, idx) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.45, delay: idx * 0.05, ease: EASE }}
              className={`rounded-[32px] p-7 ${accent}`}
            >
              <Icon
                className={`h-8 w-8 ${idx === 0 ? 'text-[#0A0A0A]' : 'text-[#FDE047]'}`}
              />
              <h3 className="mt-5 text-xl font-black tracking-tight">{title}</h3>
              <p
                className={`mt-2 text-sm leading-relaxed ${
                  idx === 0 ? 'text-[#0A0A0A]/80 font-medium' : 'text-[#A3A3A3]'
                }`}
              >
                {body}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ================================================================= */}
      {/* ASK THE MATCH INTERACTIVE SHOWCASE                                */}
      {/* ================================================================= */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.35fr] lg:items-center">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
              Ask the Match
            </p>
            <h2 className="mt-2 text-3xl font-black uppercase tracking-tight sm:text-5xl">
              ZERO FAKE STATS. JUST FACTS.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#A3A3A3]">
              Ask who leads the run chart, check the current run rate, or recap the last over.
              Answers are grounded strictly in the live PostgreSQL ball log — and refuse to
              hallucinate when data isn&apos;t there.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild size="md">
                <Link href="/ask">Open Full AI Studio</Link>
              </Button>
              <Button asChild variant="glass" size="md">
                <Link href="/predictions">Call Next Over</Link>
              </Button>
            </div>
          </div>
          <AskTheMatch matchId="demo" />
        </div>
      </section>

      {/* ================================================================= */}
      {/* INTERACTIVE CRICKET IQ QUIZ                                       */}
      {/* ================================================================= */}
      <section className="mx-auto max-w-6xl px-6 py-10">
        <CricketTrivia />
      </section>

      {/* ================================================================= */}
      {/* COMMUNITY & FINAL CTA                                             */}
      {/* ================================================================= */}
      <section className="mx-auto max-w-6xl px-6 py-16 md:py-24">
        <div className="relative overflow-hidden rounded-[48px] bg-[#FDE047] px-8 py-14 text-[#0A0A0A] md:px-14 md:py-20">
          <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-3.5 py-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-[#FDE047]">
                <MessageSquare className="h-3.5 w-3.5" />
                Every Fan. Every Over.
              </span>
              <h2 className="mt-4 text-4xl font-black uppercase leading-[0.95] tracking-tight sm:text-6xl">
                READY FOR THE NEXT BALL?
              </h2>
              <p className="mt-3 text-sm font-semibold text-[#0A0A0A]/80 sm:text-base">
                Join live fans calling overs, reacting in real time, and climbing the verified
                prediction leaderboard.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild variant="onyx" size="lg">
                <Link href="/auth/signup">Create Account</Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="lg"
                className="border-2 border-[#0A0A0A] text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#FDE047]"
              >
                <Link href="/live">Enter Arena</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
