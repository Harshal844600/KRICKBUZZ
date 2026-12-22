'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#0A0A0A] p-6 font-sans text-white antialiased">
        <div className="max-w-lg rounded-[32px] border border-white/20 bg-[#171717] p-10 text-center">
          <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#FDE047]">
            Krikbuzz Live
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">Match interrupted.</h1>
          <p className="mt-3 text-sm text-[#A3A3A3]">
            An unexpected application error occurred. Please retry to reconnect to the stadium feed.
          </p>
          {error.digest ? (
            <p className="mt-3 font-mono text-[11px] text-white/50">Ref: {error.digest}</p>
          ) : null}
          <button
            type="button"
            onClick={reset}
            className="mt-7 rounded-full bg-[#FDE047] px-6 py-3 text-xs font-black uppercase tracking-wider text-[#0A0A0A] transition hover:bg-[#FEF08A]"
          >
            Reconnect Now
          </button>
        </div>
      </body>
    </html>
  );
}
