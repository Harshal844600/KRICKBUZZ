'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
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
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useUiStore } from '@/stores/ui-store';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/live', label: 'Live', icon: Radio },
  { href: '/chat', label: 'Chat', icon: MessageSquare },
  { href: '/play', label: 'Play', icon: Gamepad2 },
  { href: '/predictions', label: 'Predictions', icon: Target },
  { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { href: '/ask', label: 'Ask AI', icon: Sparkles },
  { href: '/profile', label: 'Profile', icon: User },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const isHeroPage = pathname === '/';

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/live') return pathname === '/live' || pathname.startsWith('/matches/');
    return pathname.startsWith(href);
  };

  return (
    <>
      {/* Desktop Floating Glass Navigation */}
      <header className="fixed inset-x-0 top-11 z-50 hidden px-6 md:flex md:justify-center">
        <nav
          aria-label="Primary navigation"
          className={cn(
            'flex w-full max-w-6xl items-center justify-between rounded-full border px-4 py-2.5 backdrop-blur-xl transition-colors duration-300',
            isHeroPage
              ? 'border-[#0A0A0A]/15 bg-[#0A0A0A]/85 text-white shadow-glass'
              : 'border-white/20 bg-[#171717]/80 text-white shadow-glass',
          )}
        >
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-full pl-1 pr-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FDE047] text-[#0A0A0A]">
              <Zap className="h-5 w-5 fill-[#0A0A0A]" />
            </span>
            <span className="text-sm font-black tracking-tight">
              KRIKBUZZ <span className="text-[#FDE047]">LIVE</span>
            </span>
          </Link>

          <ul className="flex items-center gap-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = isActive(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative flex items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]',
                      active ? 'text-[#0A0A0A]' : 'text-white/75 hover:text-white',
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="desktop-nav-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 -z-10 rounded-full bg-[#FDE047]"
                      />
                    ) : null}
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </Link>
                </li>
              );
            })}
            {user?.role === 'admin' ? (
              <li>
                <Link
                  href="/admin"
                  className={cn(
                    'relative flex items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] transition-colors',
                    pathname.startsWith('/admin')
                      ? 'bg-[#EF4444] text-white'
                      : 'text-[#FCA5A5] hover:bg-white/10',
                  )}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Admin</span>
                </Link>
              </li>
            ) : null}
          </ul>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open quick command palette"
              className="hidden items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/75 transition hover:border-[#FDE047]/60 hover:text-white xl:inline-flex"
            >
              <Search className="h-3 w-3 text-[#FDE047]" />
              <span>Ctrl K</span>
            </button>
            {user ? (
              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold transition hover:bg-white/20"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FDE047] text-[10px] font-black text-[#0A0A0A]">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[96px] truncate">{user.name}</span>
              </Link>
            ) : (
              <>
                <Link
                  href="/auth/login"
                  className="rounded-full px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white/80 transition hover:text-white"
                >
                  Log in
                </Link>
                <Link
                  href="/auth/signup"
                  className="rounded-full bg-[#FDE047] px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider text-[#0A0A0A] transition hover:bg-[#FEF08A] hover:scale-105 active:scale-95"
                >
                  Join
                </Link>
              </>
            )}
          </div>
        </nav>
      </header>

      {/* Mobile Compact Header */}
      <header className="fixed inset-x-0 top-0 z-50 flex h-14 items-center justify-between border-b border-white/10 bg-[#0A0A0A]/85 px-4 backdrop-blur-xl md:hidden">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FDE047] text-[#0A0A0A]">
            <Zap className="h-4 w-4 fill-[#0A0A0A]" />
          </span>
          <span className="text-sm font-black tracking-tight text-white">
            KRIKBUZZ <span className="text-[#FDE047]">LIVE</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          {user?.role === 'admin' ? (
            <Link
              href="/admin"
              className="rounded-full border border-[#EF4444]/40 bg-[#EF4444]/20 px-3 py-1 text-[10px] font-bold uppercase text-[#FCA5A5]"
            >
              Admin
            </Link>
          ) : null}
          {!user ? (
            <Link
              href="/auth/login"
              className="rounded-full bg-[#FDE047] px-3.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0A0A0A]"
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

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-white/15 bg-[#0A0A0A]/92 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <ul className="grid grid-cols-8 gap-0.5 py-1.5">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[9px] font-bold uppercase tracking-wider transition',
                    active ? 'bg-[#FDE047] text-[#0A0A0A]' : 'text-[#A3A3A3] hover:text-white',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate">
                    {label === 'Leaderboard'
                      ? 'Rank'
                      : label === 'Predictions'
                        ? 'Call'
                        : label === 'Ask AI'
                          ? 'AI'
                          : label === 'Profile'
                            ? 'Me'
                            : label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
