'use client';

import { useEffect, useState } from 'react';
import { Sparkles, Send, Mic, MicOff, Database } from 'lucide-react';
import type { AskMatchResponse } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { isBackendConfigured } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const QUICK_QUESTIONS_LIVE_DEMO = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'How many wickets have fallen?',
  'Who is bowling?',
  'How many overs are remaining?',
  'What happened in the last over?',
];

const QUICK_QUESTIONS_CLOUD = [
  'Which matches are live right now?',
  'Latest match results today?',
  'Show upcoming fixtures',
  'Summarize current scores',
];

interface Turn {
  id: string;
  question: string;
  response?: AskMatchResponse;
  error?: string;
}

type SpeechRecCtor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

export function AskTheMatch({ matchId = 'demo' }: { matchId?: string }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [standaloneMode, setStandaloneMode] = useState(false);

  useEffect(() => {
    setStandaloneMode(!isBackendConfigured());
  }, []);

  async function submitQuestion(q: string) {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    const turnId = `${Date.now()}`;
    setTurns((prev) => [...prev, { id: turnId, question: trimmed }]);
    setQuestion('');
    setLoading(true);
    try {
      const response = await api.askMatch(matchId, trimmed);
      setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, response } : t)));
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to reach Ask the Match AI.';
      setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, error: msg } : t)));
    } finally {
      setLoading(false);
    }
  }

  function startVoiceInput() {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setQuestion(transcript);
        void submitQuestion(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  return (
    <section
      aria-label="Ask the Match AI Assistant"
      className="glass-panel-dark flex w-full min-w-0 flex-col overflow-hidden p-5 sm:p-6 md:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            <Sparkles className="h-3.5 w-3.5" />
            Database-Grounded Companion
          </p>
          <h2 className="mt-1 text-2xl font-black uppercase tracking-tight text-white sm:text-3xl">
            ASK THE MATCH.
          </h2>
          <p className="mt-1 text-xs text-[#A3A3A3]">
            Your intelligent cricket companion. Every number is verified directly from persisted ball logs.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/40 bg-[#22C55E]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#86EFAC]">
          <Database className="h-3 w-3" />
          Zero Hallucination Guard
        </span>
      </div>

      {/* Cloud live-feed badge when running standalone without Express API */}
      {standaloneMode ? (
        <div className="mt-4 rounded-2xl border border-[#22C55E]/35 bg-[#22C55E]/10 px-4 py-2.5 text-xs text-[#86EFAC]">
          <strong>Live Feed Grounded:</strong> Answering directly from real-time verified ESPNcricinfo RSS &amp; CricketData scores with zero hallucination.
        </div>
      ) : null}

      {/* Quick chips — single-row snap carousel on mobile */}
      <div className="no-scrollbar mt-5 flex w-full min-w-0 flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {(standaloneMode ? QUICK_QUESTIONS_CLOUD : QUICK_QUESTIONS_LIVE_DEMO).map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void submitQuestion(q)}
            disabled={loading}
            className="min-h-[38px] shrink-0 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-white/85 transition hover:border-[#FDE047] hover:bg-[#FDE047]/15 hover:text-[#FDE047] disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Transcript */}
      <div className="mt-6 min-h-[220px] max-h-[420px] space-y-4 overflow-y-auto pr-1" aria-live="polite">
        {turns.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 p-8 text-center text-xs text-[#A3A3A3]">
            Ask anything about the current score, top scorer, bowling figures, run rates, extras, or last over.
          </div>
        ) : (
          turns.map((turn) => (
            <div key={turn.id} className="space-y-2">
              <div className="flex justify-end">
                <p className="max-w-[85%] rounded-[24px] rounded-tr-md bg-[#FDE047] px-4 py-2.5 text-sm font-bold text-[#0A0A0A]">
                  {turn.question}
                </p>
              </div>
              <div className="flex justify-start">
                <div className="max-w-[90%] rounded-[24px] rounded-tl-md border border-white/15 bg-white/[0.06] px-4 py-3 text-sm text-white/95">
                  {turn.error ? (
                    <p className="text-[#FCA5A5]">{turn.error}</p>
                  ) : turn.response ? (
                    <>
                      <p className="leading-relaxed">{turn.response.answer}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[#FDE047]">
                          {turn.response.intent.replace('_', ' ')}
                        </span>
                        <span>Source: {turn.response.provider}</span>
                      </div>
                    </>
                  ) : (
                    <p className="animate-pulse text-[#A3A3A3]">Querying verified match data…</p>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Input bar + optional voice input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(question);
        }}
        className="mt-5 flex items-center gap-2"
      >
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask: Who is the top scorer?"
          maxLength={300}
          aria-label="Ask the Match question"
          className="rounded-full"
        />
        <Button
          type="button"
          variant="glass"
          size="icon"
          onClick={startVoiceInput}
          aria-label={listening ? 'Listening for voice question' : 'Ask with voice'}
          title="Voice input (browser Speech Recognition)"
          className="h-12 w-12 shrink-0"
        >
          {listening ? <MicOff className="h-4 w-4 text-[#EF4444]" /> : <Mic className="h-4 w-4" />}
        </Button>
        <Button
          type="submit"
          size="icon"
          disabled={loading || !question.trim()}
          aria-label="Send question"
          className="h-12 w-12 shrink-0"
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </section>
  );
}
