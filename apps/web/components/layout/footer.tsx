import Link from 'next/link';
import { Zap } from 'lucide-react';

export function Footer() {
  return (
    <footer className="relative border-t border-white/10 bg-[#0A0A0A] pb-[calc(6rem+env(safe-area-inset-bottom))] pt-12 text-white md:pb-12 md:pt-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4 md:gap-10">
          <div className="col-span-2">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FDE047] text-[#0A0A0A]">
                <Zap className="h-5 w-5 fill-[#0A0A0A]" />
              </span>
              <span className="text-xl font-black tracking-tight">
                KRIKBUZZ <span className="text-[#FDE047]">LIVE</span>
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-sm text-[#A3A3A3]">
              Every Ball. Every Moment. Every Fan. Real-time WebSocket cricket scoring,
              grounded AI intelligence, over predictions, and moderated live fan arenas.
            </p>
          </div>
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FDE047]">
              Match Centre
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#A3A3A3]">
              <li><Link href="/live" className="hover:text-white">Live Arena (Demo)</Link></li>
              <li><Link href="/chat" className="hover:text-white">Live Fan Chat</Link></li>
              <li><Link href="/play" className="hover:text-white">Super Over Arcade</Link></li>
              <li><Link href="/matches" className="hover:text-white">Explore Matches</Link></li>
              <li><Link href="/predictions" className="hover:text-white">Over Predictions</Link></li>
              <li><Link href="/leaderboard" className="hover:text-white">Leaderboard</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FDE047]">
              Intelligence
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#A3A3A3]">
              <li><Link href="/ask" className="hover:text-white">Ask the Match AI</Link></li>
              <li><Link href="/profile" className="hover:text-white">Fan Profile</Link></li>
              <li><Link href="/admin" className="hover:text-white">Admin Console</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs text-[#A3A3A3] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} KRIKBUZZ LIVE. Built for real-time scale.</p>
          <p className="uppercase tracking-[0.14em] text-white/50">
            Hyper-Saturated Fluid Edition
          </p>
        </div>
      </div>
    </footer>
  );
}
