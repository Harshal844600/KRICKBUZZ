'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Radio,
  Target,
  Trophy,
  Sparkles,
  User,
  Volume2,
  VolumeX,
  Drum,
  ShieldCheck,
  Calendar,
  X,
  Gamepad2,
  MessageSquare,
} from 'lucide-react';
import { useUiStore } from '@/stores/ui-store';
import { useAuthStore } from '@/stores/auth-store';
import { playDholBeat } from '@/components/match/cricket-audio';

interface PaletteAction {
  id: string;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export function CommandPalette() {
  const router = useRouter();
  const open = useUiStore((s) => s.commandOpen);
  const setOpen = useUiStore((s) => s.setCommandOpen);
  const toggleCommand = useUiStore((s) => s.toggleCommand);
  const soundEnabled = useUiStore((s) => s.soundEnabled);
  const toggleSound = useUiStore((s) => s.toggleSound);
  const clickFxEnabled = useUiStore((s) => s.clickFxEnabled);
  const toggleClickFx = useUiStore((s) => s.toggleClickFx);
  const user = useAuthStore((s) => s.user);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        toggleCommand();
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen, toggleCommand]);

  const actions: PaletteAction[] = [
    {
      id: 'live',
      label: 'Enter Live Arena (demo)',
      subtitle: 'Watch ball-by-ball WebSocket feed, Wagon Wheel & chat',
      icon: Radio,
      run: () => router.push('/live'),
    },
    {
      id: 'chat',
      label: 'Open Live Fan Chat Arena',
      subtitle: 'Real-time moderated stadium chat with chant chips',
      icon: MessageSquare,
      run: () => router.push('/chat'),
    },
    {
      id: 'play',
      label: 'Play Super Over Arcade',
      subtitle: 'Time your swing against yorkers, bouncers & spin',
      icon: Gamepad2,
      run: () => router.push('/play'),
    },
    {
      id: 'matches',
      label: 'Explore Matches & Fixtures',
      subtitle: 'Live, upcoming, and archive match scorecards',
      icon: Calendar,
      run: () => router.push('/matches'),
    },
    {
      id: 'predictions',
      label: 'Call the Next Over',
      subtitle: 'Lock 0-5, 6-10, or 11+ before the over begins',
      icon: Target,
      run: () => router.push('/predictions'),
    },
    {
      id: 'leaderboard',
      label: 'View Live Leaderboard',
      subtitle: 'Check Match Boss, Pitch Pundit & Superfan ranks',
      icon: Trophy,
      run: () => router.push('/leaderboard'),
    },
    {
      id: 'ask',
      label: 'Ask the Match AI',
      subtitle: 'Ask grounded questions directly from match database',
      icon: Sparkles,
      run: () => router.push('/ask'),
    },
    {
      id: 'profile',
      label: 'My Fan Profile',
      subtitle: 'Prediction accuracy, stats & history',
      icon: User,
      run: () => router.push('/profile'),
    },
    {
      id: 'sound',
      label: soundEnabled ? 'Mute Stadium Sound Effects' : 'Enable Stadium Sound Effects',
      subtitle: 'Bat crack, stump rattle & dhol audio cues',
      icon: soundEnabled ? VolumeX : Volume2,
      run: () => toggleSound(),
    },
    {
      id: 'click-fx',
      label: clickFxEnabled ? 'Disable Bat-Ball Click Animation' : 'Enable Bat-Ball Click Animation',
      subtitle: 'Swing a mini willow bat & launch a cricket ball on every click',
      icon: Sparkles,
      run: () => toggleClickFx(),
    },
    {
      id: 'dhol',
      label: 'Play Stadium Dhol Beat',
      subtitle: 'Trigger a double-beat celebration rhythm',
      icon: Drum,
      run: () => playDholBeat(),
    },
    ...(user?.role === 'admin'
      ? [
          {
            id: 'admin',
            label: 'Admin Telemetry Console',
            subtitle: 'Simulator controls, WS clients, AI & moderation health',
            icon: ShieldCheck,
            run: () => router.push('/admin'),
          },
        ]
      : []),
  ];

  const filtered = actions.filter(
    (a) =>
      a.label.toLowerCase().includes(query.toLowerCase()) ||
      a.subtitle.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-start justify-center bg-black/75 px-4 pt-24 backdrop-blur-md"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Krikbuzz Live quick command menu"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -12 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-[32px] border border-[#FDE047]/40 bg-[#141414]/95 shadow-glass backdrop-blur-xl"
          >
            <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
              <Search className="h-5 w-5 text-[#FDE047]" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to arena, predictions, leaderboard, or sound…"
                className="flex-1 bg-transparent text-sm text-white placeholder:text-[#A3A3A3] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close command menu"
                className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-96 space-y-1 overflow-y-auto p-3">
              {filtered.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#A3A3A3]">No matching actions.</p>
              ) : (
                filtered.map(({ id, label, subtitle, icon: Icon, run }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      run();
                      setOpen(false);
                      setQuery('');
                    }}
                    className="flex w-full items-center gap-3.5 rounded-2xl px-4 py-3 text-left transition hover:bg-[#FDE047] hover:text-[#0A0A0A] group"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#FDE047] group-hover:bg-[#0A0A0A] group-hover:text-[#FDE047]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-black tracking-tight">{label}</p>
                      <p className="truncate text-[11px] text-[#A3A3A3] group-hover:text-[#0A0A0A]/75">
                        {subtitle}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className="flex items-center justify-between border-t border-white/10 px-5 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
              <span>Krikbuzz Quick Jump</span>
              <span>ESC to close · Ctrl+K anytime</span>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
