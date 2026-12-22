'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, CheckCircle2, XCircle, RotateCcw, Flame } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useUiStore } from '@/stores/ui-store';
import { playBatCrack, playStumpRattle } from '@/components/match/cricket-audio';

interface QuizQuestion {
  q: string;
  options: [string, string, string, string];
  answerIdx: number;
  fact: string;
}

const QUESTIONS: QuizQuestion[] = [
  {
    q: 'Who holds the highest individual ODI score of 264?',
    options: ['Virat Kohli', 'Rohit Sharma', 'Virender Sehwag', 'Chris Gayle'],
    answerIdx: 1,
    fact: 'Rohit Sharma scored 264 off 173 balls against Sri Lanka at Eden Gardens in 2014.',
  },
  {
    q: 'In which year did India win the inaugural ICC Men’s T20 World Cup?',
    options: ['2005', '2007', '2009', '2011'],
    answerIdx: 1,
    fact: 'MS Dhoni’s young Indian side beat Pakistan by 5 runs in Johannesburg in 2007.',
  },
  {
    q: 'Who took all 10 wickets in a single Test innings for India?',
    options: ['Harbhajan Singh', 'R. Ashwin', 'Anil Kumble', 'Kapil Dev'],
    answerIdx: 2,
    fact: 'Anil Kumble took 10/74 against Pakistan at Feroz Shah Kotla, Delhi in 1999.',
  },
  {
    q: 'Which bowler famously won the 2024 T20 World Cup Player of the Tournament?',
    options: ['Jasprit Bumrah', 'Arshdeep Singh', 'Hardik Pandya', 'Kuldeep Yadav'],
    answerIdx: 0,
    fact: 'Jasprit Bumrah took 15 wickets at a stunning economy of 4.17.',
  },
  {
    q: 'How many balls are bowled in a single legal cricket over?',
    options: ['5', '6', '7', '8'],
    answerIdx: 1,
    fact: 'Standard cricket laws specify 6 legal deliveries per over; wides and no-balls don’t count.',
  },
  {
    q: 'Which dismissal is NOT credited to the bowler’s wicket tally?',
    options: ['LBW', 'Stumped', 'Run Out', 'Hit Wicket'],
    answerIdx: 2,
    fact: 'Run-outs are fielding dismissals and are excluded from the bowler’s wickets column.',
  },
  {
    q: 'Who struck 6 sixes in one over in the 2007 T20 World Cup?',
    options: ['Yuvraj Singh', 'MS Dhoni', 'Suresh Raina', 'Gautam Gambhir'],
    answerIdx: 0,
    fact: 'Yuvraj Singh smashed Stuart Broad for 6 sixes in Durban to reach a 12-ball fifty.',
  },
  {
    q: 'What is the length of a standard cricket pitch between popping creases/stumps?',
    options: ['18 yards', '20 yards', '22 yards', '24 yards'],
    answerIdx: 2,
    fact: 'A cricket pitch measures exactly 22 yards (20.12 meters) between the two sets of stumps.',
  },
];

export function CricketTrivia() {
  const soundEnabled = useUiStore((s) => s.soundEnabled);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [done, setDone] = useState(false);

  const current = QUESTIONS[idx]!;
  const isCorrect = picked === current.answerIdx;

  function choose(optIdx: number) {
    if (picked !== null) return;
    setPicked(optIdx);
    if (optIdx === current.answerIdx) {
      setScore((s) => s + 1);
      setStreak((st) => st + 1);
      if (soundEnabled) playBatCrack('six');
    } else {
      setStreak(0);
      if (soundEnabled) playStumpRattle();
    }
  }

  function nextQuestion() {
    if (idx + 1 >= QUESTIONS.length) {
      setDone(true);
      return;
    }
    setIdx((i) => i + 1);
    setPicked(null);
  }

  function restart() {
    setIdx(0);
    setPicked(null);
    setScore(0);
    setStreak(0);
    setDone(false);
  }

  return (
    <section
      aria-label="Interactive cricket trivia quiz"
      className="glass-panel-dark p-6 md:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-[#FDE047]">
            <Brain className="h-3.5 w-3.5" />
            Matchday Brain Teaser
          </p>
          <h3 className="mt-1 text-2xl font-black uppercase tracking-tight text-white">
            CRICKET IQ CHALLENGE.
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {streak >= 2 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F97316]/20 px-3 py-1 text-[11px] font-black uppercase text-[#FDBA74]">
              <Flame className="h-3.5 w-3.5" /> {streak} Streak
            </span>
          ) : null}
          <span className="tabular-nums rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-black text-[#FDE047]">
            {score} / {QUESTIONS.length}
          </span>
        </div>
      </div>

      {/* Progress dots */}
      <div className="mt-4 flex gap-1.5">
        {QUESTIONS.map((_, i) => (
          <span
            key={i}
            className={cn(
              'h-1.5 flex-1 rounded-full transition-colors',
              i < idx || done
                ? 'bg-[#22C55E]'
                : i === idx
                  ? 'bg-[#FDE047]'
                  : 'bg-white/10',
            )}
          />
        ))}
      </div>

      <AnimatePresence mode="wait">
        {done ? (
          <motion.div
            key="done"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 rounded-[28px] border border-[#FDE047]/40 bg-[#FDE047]/10 p-6 text-center"
          >
            <p className="text-3xl font-black text-[#FDE047]">
              {score} / {QUESTIONS.length}
            </p>
            <p className="mt-1 text-sm font-bold text-white">
              {score >= 7
                ? 'Absolute Cricket Encyclopedia!'
                : score >= 5
                  ? 'Solid Match Pundit!'
                  : 'Keep warming up in the nets!'}
            </p>
            <Button onClick={restart} size="sm" className="mt-4">
              <RotateCcw className="h-3.5 w-3.5" /> Play Again
            </Button>
          </motion.div>
        ) : (
          <motion.div
            key={idx}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.2 }}
            className="mt-6"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
              Question {idx + 1} of {QUESTIONS.length}
            </p>
            <h4 className="mt-1.5 text-lg font-black text-white sm:text-xl">{current.q}</h4>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {current.options.map((opt, i) => {
                const selected = picked === i;
                const correctOpt = i === current.answerIdx;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={picked !== null}
                    onClick={() => choose(i)}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-2xl border px-4 py-3.5 text-left text-sm font-bold transition',
                      picked === null
                        ? 'border-white/15 bg-white/[0.05] text-white hover:border-[#FDE047] hover:bg-[#FDE047]/15'
                        : correctOpt
                          ? 'border-[#22C55E] bg-[#22C55E]/20 text-[#86EFAC]'
                          : selected
                            ? 'border-[#EF4444] bg-[#EF4444]/20 text-[#FCA5A5]'
                            : 'border-white/10 bg-white/[0.03] text-white/40',
                    )}
                  >
                    <span>{opt}</span>
                    {picked !== null && correctOpt ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22C55E]" />
                    ) : picked !== null && selected ? (
                      <XCircle className="h-4 w-4 shrink-0 text-[#EF4444]" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {picked !== null ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.05] px-4 py-3">
                <p className="text-xs text-white/85">
                  <strong className={isCorrect ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
                    {isCorrect ? 'Spot on!' : 'Not quite.'}
                  </strong>{' '}
                  {current.fact}
                </p>
                <Button size="sm" onClick={nextQuestion}>
                  {idx + 1 >= QUESTIONS.length ? 'See Score' : 'Next Ball →'}
                </Button>
              </div>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
