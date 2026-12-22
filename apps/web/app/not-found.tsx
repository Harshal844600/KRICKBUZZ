import Link from 'next/link';
import { Radio, Home, Calendar } from 'lucide-react';

export default function NotFound() {
  return (
    <section className="mx-auto flex min-h-[72vh] max-w-2xl flex-col items-center justify-center px-6 py-28 text-center">
      <div className="w-full rounded-[32px] border border-white/20 bg-white/10 p-10 shadow-glass backdrop-blur-xl">
        <p className="tabular-nums text-7xl font-black tracking-tighter text-[#FDE047] md:text-8xl">
          404
        </p>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-white md:text-3xl">
          Clean bowled — page not found.
        </h1>
        <p className="mt-3 text-sm text-[#A3A3A3]">
          That pavilion route doesn&apos;t exist. Jump back into live scores or browse all matches.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/live"
            className="inline-flex items-center gap-2 rounded-full bg-[#FDE047] px-6 py-3 text-xs font-black uppercase tracking-wider text-[#0A0A0A] transition hover:bg-[#FEF08A]"
          >
            <Radio className="h-4 w-4" aria-hidden="true" /> Enter Live Arena
          </Link>
          <Link
            href="/matches"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-6 py-3 text-xs font-black uppercase tracking-wider text-white transition hover:bg-white/20"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" /> All Matches
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-3 text-xs font-bold uppercase tracking-wider text-white/80 transition hover:text-white"
          >
            <Home className="h-4 w-4" aria-hidden="true" /> Home
          </Link>
        </div>
      </div>
    </section>
  );
}
