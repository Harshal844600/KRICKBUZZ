'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Krikbuzz route error boundary caught:', error);
  }, [error]);

  return (
    <section className="mx-auto flex min-h-[72vh] max-w-2xl flex-col items-center justify-center px-6 py-28 text-center">
      <div className="w-full rounded-[32px] border border-white/20 bg-white/10 p-10 shadow-glass backdrop-blur-xl">
        <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#EF4444]/20 text-[#FCA5A5]">
          <AlertTriangle className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#FDE047]">
          Third Umpire Review
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-white md:text-4xl">
          Something went wrong on this screen.
        </h1>
        <p className="mt-3 text-sm text-[#A3A3A3]">
          Live match scoring continues uninterrupted in the background. Try reloading this view or head back to the arena.
        </p>
        {error.digest ? (
          <p className="mt-3 font-mono text-[11px] text-white/50">Ref: {error.digest}</p>
        ) : null}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-2 rounded-full bg-[#FDE047] px-6 py-3 text-xs font-black uppercase tracking-wider text-[#0A0A0A] transition hover:bg-[#FEF08A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0A0A]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Try Again
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-6 py-3 text-xs font-black uppercase tracking-wider text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
          >
            <Home className="h-4 w-4" aria-hidden="true" /> Back Home
          </Link>
        </div>
      </div>
    </section>
  );
}
