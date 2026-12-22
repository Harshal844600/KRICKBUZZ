'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence, useScroll, useSpring } from 'framer-motion';
import {
  Home,
  Radio,
  Target,
  Trophy,
  Sparkles,
  User,
  ShieldCheck,
  Zap,
  Search,
  Gamepad2,
  MessageSquare,
  Calendar,
  Volume2,
  VolumeX,
  ChevronDown,
  LogOut,
  Wand2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useUiStore } from '@/stores/ui-store';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { api } from '@/lib/api';

const DESKTOP_PRIMARY = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/live', label: 'Live', icon: Radio, liveDot: true },
  { href: '/matches', label: 'Matches', icon: Calendar },
  { href: '/chat', label: 'Chat', icon: MessageSquare },
  { href: '/play', label: 'Play', icon: Gamepad2 },
  { href: '/predictions', label: 'Predict', icon: Target },
] as const;

const MOBILE_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/live', label: 'Live', icon: Radio },
  { href: '/chat', label: 'Chat', icon: MessageSquare },
  { href: '/play', label: 'Play', icon: Gamepad2 },
  { href: '/predictions', label: 'Call', icon: Target },
  { href: '/leaderboard', label: 'Rank', icon: Trophy },
  { href: '/ask', label: 'AI', icon: Sparkles },
  { href: '/profile', label: 'Me', icon: User },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const clearSession = useAuthStore((s) => s.clearSession);

  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const soundEnabled = useUiStore((s) => s.soundEnabled);
  const toggleSound = useUiStore((s) => s.toggleSound);
  const clickFxEnabled = useUiStore((s) => s.clickFxEnabled);
  const toggleClickFx = useUiStore((s) => s.toggleClickFx);

  const demoScore = useLiveMatchStore((s) => {
    const sb = s.matches['demo']?.scoreboard;
    if (!sb) return null;
    const inn = sb.innings.find((i) => i.inningsNumber === sb.currentInningsNumber) ?? sb.innings[0];
    return inn ? `${inn.battingTeamShort} ${inn.runs}/${inn.wickets}` : null;
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 260, damping: 32, restDelta: 0.001 });

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/live') return pathname === '/live' || pathname.startsWith('/matches/');
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  async function handleLogout() {
    await api.logout(token).catch(() => {});
    clearSession();
    setMenuOpen(false);
    router.push('/');
  }

  return (
    <>
      {/* Desktop Floating Glass Navigation — strictly single-line, zero wrap */}
      <header className="fixed inset-x-0 top-10 z-50 hidden px-4 md:flex md:justify-center lg:px-6">
        <nav
          aria-label="Primary navigation"
          className="relative flex w-full max-w-7xl items-center justify-between gap-3 rounded-full border border-white/20 bg-[#121212]/92 px-3 py-2 text-white shadow-[0_20px_60px_-15px_rgba(0,0,0,0.75)] backdrop-blur-xl"
        >
          {/* Left: Brand Lockup (never wraps, never squishes) */}
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full pl-1 pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FDE047] text-[#0A0A0A] shadow-[0_0_20px_rgba(253,224,71,0.35)]">
              <Zap className="h-4 w-4 fill-[#0A0A0A]" />
            </span>
            <span className="whitespace-nowrap text-[14px] font-black tracking-tight text-white">
              KRIKBUZZ <span className="text-[#FDE047]">LIVE</span>
            </span>
          </Link>

          {/* Center: Crisp Primary Tabs */}
          <ul className="relative isolate flex shrink-0 items-center gap-0.5 rounded-full border border-white/[0.08] bg-white/[0.04] p-1">
            {DESKTOP_PRIMARY.map(({ href, label, icon: Icon, ...rest }) => {
              const active = isActive(href);
              const showLiveDot = 'liveDot' in rest && rest.liveDot;
              return (
                <li key={href} className="shrink-0">
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    title={showLiveDot && demoScore ? `Live now: ${demoScore}` : label}
                    className={cn(
                      'relative flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-[11px] font-extrabold uppercase tracking-[0.1em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047] lg:px-4',
                      active ? 'text-[#0A0A0A]' : 'text-white/75 hover:bg-white/[0.07] hover:text-white',
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="desktop-nav-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 -z-10 rounded-full bg-[#FDE047] shadow-cyber"
                      />
                    ) : null}
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                    {showLiveDot ? (
                      <span
                        className={cn(
                          'h-1.5 w-1.5 shrink-0 rounded-full animate-pulse-live',
                          active ? 'bg-[#0A0A0A]' : 'bg-[#EF4444]',
                        )}
                      />
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Right: Handy Utility Cluster + User Menu */}
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href="/ask"
              className={cn(
                'hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-2 text-[11px] font-extrabold uppercase tracking-[0.08em] transition lg:inline-flex',
                isActive('/ask')
                  ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                  : 'border-[#FDE047]/35 bg-[#FDE047]/10 text-[#FDE047] hover:bg-[#FDE047]/20',
              )}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>Ask AI</span>
            </Link>

            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? 'Mute cricket SFX' : 'Enable cricket SFX'}
              title={soundEnabled ? 'Stadium SFX On' : 'Turn on Bat/Stump/Dhol SFX'}
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition',
                soundEnabled
                  ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                  : 'border-white/15 bg-white/[0.06] text-white/75 hover:border-white/30 hover:text-white',
              )}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open quick search (Ctrl+K)"
              title="Quick Jump (Ctrl+K)"
              className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.06] px-3 text-[10px] font-extrabold uppercase tracking-wider text-white/80 transition hover:border-[#FDE047]/60 hover:text-white"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-[#FDE047]" />
              <span className="hidden xl:inline">Ctrl+K</span>
            </button>

            {user ? (
              <div ref={menuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-white/20 bg-white/10 pl-1.5 pr-3 text-xs font-extrabold text-white transition hover:border-[#FDE047]/60 hover:bg-white/15"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FDE047] text-[10px] font-black text-[#0A0A0A]">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="max-w-[92px] truncate">{user.name}</span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 text-white/70 transition-transform',
                      menuOpen ? 'rotate-180' : '',
                    )}
                  />
                </button>

                <AnimatePresence>
                  {menuOpen ? (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.96 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute right-0 top-12 w-60 overflow-hidden rounded-[24px] border border-white/20 bg-[#141414]/98 p-2 shadow-glass backdrop-blur-xl"
                    >
                      <div className="border-b border-white/10 px-3 py-2.5">
                        <p className="truncate text-xs font-black text-white">{user.name}</p>
                        <p className="truncate text-[10px] text-[#A3A3A3]">{user.email}</p>
                      </div>

                      <div className="mt-1 space-y-0.5 text-xs font-bold">
                        <Link
                          role="menuitem"
                          href="/profile"
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-white/85 hover:bg-[#FDE047] hover:text-[#0A0A0A]"
                        >
                          <User className="h-4 w-4" /> My Profile &amp; Stats
                        </Link>
                        <Link
                          role="menuitem"
                          href="/leaderboard"
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-white/85 hover:bg-[#FDE047] hover:text-[#0A0A0A]"
                        >
                          <Trophy className="h-4 w-4" /> Leaderboard
                        </Link>
                        <Link
                          role="menuitem"
                          href="/ask"
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-white/85 hover:bg-[#FDE047] hover:text-[#0A0A0A] lg:hidden"
                        >
                          <Sparkles className="h-4 w-4" /> Ask the Match AI
                        </Link>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={toggleClickFx}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-white/85 hover:bg-white/10"
                        >
                          <span className="flex items-center gap-2.5">
                            <Wand2 className="h-4 w-4 text-[#FDE047]" /> Click Bat FX
                          </span>
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[9px] font-black uppercase',
                              clickFxEnabled
                                ? 'bg-[#22C55E]/20 text-[#86EFAC]'
                                : 'bg-white/10 text-[#A3A3A3]',
                            )}
                          >
                            {clickFxEnabled ? 'ON' : 'OFF'}
                          </span>
                        </button>
                        {user.role === 'admin' ? (
                          <Link
                            role="menuitem"
                            href="/admin"
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[#FCA5A5] hover:bg-[#EF4444]/20"
                          >
                            <ShieldCheck className="h-4 w-4" /> Admin Console
                          </Link>
                        ) : null}
                      </div>

                      <div className="mt-1 border-t border-white/10 pt-1">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleLogout()}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#FCA5A5] hover:bg-[#EF4444]/15"
                        >
                          <LogOut className="h-4 w-4" /> Sign Out
                        </button>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            ) : (
              <div className="flex shrink-0 items-center gap-1.5">
                <Link
                  href="/auth/login"
                  className="whitespace-nowrap rounded-full px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-white/80 transition hover:text-white"
                >
                  Log in
                </Link>
                <Link
                  href="/auth/signup"
                  className="whitespace-nowrap rounded-full bg-[#FDE047] px-4 py-2 text-[11px] font-black uppercase tracking-wider text-[#0A0A0A] transition hover:bg-[#FEF08A]"
                >
                  Join
                </Link>
              </div>
            )}
          </div>

          {/* Subtle scroll progress bar tucked inside bottom curve */}
          <motion.span
            style={{ scaleX, transformOrigin: 'left center' }}
            className="pointer-events-none absolute inset-x-6 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-[#F97316] via-[#FDE047] to-[#22C55E]"
          />
        </nav>
      </header>

      {/* Mobile Compact Header — solid opaque onyx for crisp contrast over Cyber Yellow hero */}
      <header className="fixed inset-x-0 top-0 z-50 flex h-14 w-full items-center justify-between border-b border-white/10 bg-[#0A0A0A] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] shadow-[0_6px_24px_-8px_rgba(0,0,0,0.85)] md:hidden">
        <Link href="/" className="flex shrink-0 items-center gap-2 whitespace-nowrap">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FDE047] text-[#0A0A0A]">
            <Zap className="h-4 w-4 fill-[#0A0A0A]" />
          </span>
          <span className="text-sm font-black tracking-tight text-white">
            KRIKBUZZ <span className="text-[#FDE047]">LIVE</span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundEnabled ? 'Mute SFX' : 'Enable SFX'}
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-full border',
              soundEnabled
                ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                : 'border-white/20 bg-white/10 text-white/80',
            )}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="Quick search"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[#FDE047]"
          >
            <Search className="h-4 w-4" />
          </button>
          {!user ? (
            <Link
              href="/auth/login"
              className="whitespace-nowrap rounded-full bg-[#FDE047] px-3.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0A0A0A]"
            >
              Sign in
            </Link>
          ) : (
            <Link
              href="/profile"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FDE047] text-xs font-black text-[#0A0A0A]"
              aria-label="Profile"
            >
              {user.name.slice(0, 1).toUpperCase()}
            </Link>
          )}
        </div>
      </header>

      {/* Mobile Bottom Navigation — comfortable 52px+ WCAG touch targets with horizontal scroll */}
      <nav
        aria-label="Mobile navigation"
        className="no-scrollbar fixed inset-x-0 bottom-0 z-50 w-full max-w-full overflow-x-auto border-t border-white/15 bg-[#0A0A0A] px-2 pb-[calc(0.25rem+env(safe-area-inset-bottom))] md:hidden"
      >
        <ul className="mx-auto flex w-max min-w-full justify-between gap-1 py-1.5 snap-x">
          {MOBILE_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <li key={href} className="shrink-0 snap-center">
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-[44px] min-w-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]',
                    active ? 'bg-[#FDE047] text-[#0A0A0A]' : 'text-[#A3A3A3] hover:text-white',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
