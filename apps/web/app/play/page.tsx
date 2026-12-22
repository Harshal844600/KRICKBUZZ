'use client';

import { useState } from 'react';
import { Gamepad2, Brain } from 'lucide-react';
import { SuperOverGame } from '@/components/arcade/super-over-game';
import { CricketTrivia } from '@/components/arcade/cricket-trivia';
import { cn } from '@/lib/utils';

export default function PlayPage() {
  const [mode, setMode] = useState<'game' | 'quiz'>('game');

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pb-28 pt-28 md:px-6 md:pt-36">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            Interactive Cricket Arcade
          </p>
          <h1 className="mt-2 text-4xl font-black uppercase tracking-tight sm:text-5xl">
            {mode === 'game' ? 'SUPER OVER CHALLENGE.' : 'CRICKET IQ QUIZ.'}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#A3A3A3]">
            {mode === 'game' ? (
              <>
                Time your swing against yorkers, bouncers, and off-spin in 6 electric balls. Use{' '}
                <strong className="text-white">Space</strong> to bowl &amp; swing, or{' '}
                <strong className="text-white">1 / 2 / 3</strong> for Push, Drive, or Loft.
              </>
            ) : (
              'Test your cricket knowledge between overs and keep your winning streak alive.'
            )}
          </p>
        </div>

        <div className="flex rounded-full border border-white/15 bg-white/[0.06] p-1">
          <button
            type="button"
            onClick={() => setMode('game')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-black uppercase tracking-wider transition',
              mode === 'game'
                ? 'bg-[#FDE047] text-[#0A0A0A]'
                : 'text-white/75 hover:text-white',
            )}
          >
            <Gamepad2 className="h-3.5 w-3.5" /> Super Over
          </button>
          <button
            type="button"
            onClick={() => setMode('quiz')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-black uppercase tracking-wider transition',
              mode === 'quiz'
                ? 'bg-[#FDE047] text-[#0A0A0A]'
                : 'text-white/75 hover:text-white',
            )}
          >
            <Brain className="h-3.5 w-3.5" /> Trivia Quiz
          </button>
        </div>
      </div>

      {mode === 'game' ? <SuperOverGame /> : <CricketTrivia />}
    </div>
  );
}
