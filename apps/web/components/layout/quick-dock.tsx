'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Drum, Gamepad2, MessageSquare, Radio, ChevronRight, ChevronLeft } from 'lucide-react';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { playDholBeat } from '@/components/match/cricket-audio';

/**
 * Collapsible floating stadium mini-dock (desktop) for instant one-click fun
 * and live score monitoring from any page.
 */
export function QuickDock() {
  const [collapsed, setCollapsed] = useState(false);
  const demo = useLiveMatchStore((s) => s.matches['demo']);
  const inn = demo?.scoreboard?.innings.find(
    (i) => i.inningsNumber === demo.scoreboard?.currentInningsNumber,
  );

  return (
    <aside
      aria-label="Quick matchday dock"
      className="fixed bottom-5 left-5 z-40 hidden items-center gap-1.5 rounded-full border border-white/20 bg-[#121212]/90 p-1.5 text-white shadow-glass backdrop-blur-xl md:flex"
    >
      {collapsed ? (
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label="Expand quick dock"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FDE047] text-[#0A0A0A]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      ) : (
        <>
          <Link
            href="/live"
            className="flex items-center gap-2 whitespace-nowrap rounded-full bg-white/[0.08] px-3 py-1.5 text-[11px] font-black transition hover:bg-[#FDE047] hover:text-[#0A0A0A]"
          >
            <Radio className="h-3.5 w-3.5 text-[#EF4444] animate-pulse" />
            <span className="tabular-nums">
              {inn ? `${inn.battingTeamShort} ${inn.runs}/${inn.wickets}` : 'LIVE'}
            </span>
          </Link>
          <Link
            href="/chat"
            title="Live Chat Arena"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-white/85 transition hover:bg-[#FDE047] hover:text-[#0A0A0A]"
          >
            <MessageSquare className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/play"
            title="Super Over Arcade & Quiz"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-white/85 transition hover:bg-[#FDE047] hover:text-[#0A0A0A]"
          >
            <Gamepad2 className="h-3.5 w-3.5" />
          </Link>
          <motion.button
            type="button"
            whileTap={{ scale: 0.85 }}
            onClick={() => playDholBeat()}
            title="Play Stadium Dhol Beat!"
            aria-label="Play Stadium Dhol Beat"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F97316] text-white transition hover:bg-[#FB923C]"
          >
            <Drum className="h-3.5 w-3.5" />
          </motion.button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse quick dock"
            className="flex h-8 w-7 items-center justify-center rounded-full text-white/50 hover:text-white"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        </>
      )}
    </aside>
  );
}
