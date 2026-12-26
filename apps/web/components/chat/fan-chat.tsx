'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Send, ShieldAlert, MessageSquare, Radio } from 'lucide-react';
import type { ChatMessageItem } from '@krikbuzz/shared';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { api, ApiError } from '@/lib/api';
import { supabaseClient } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth-store';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { useToastStore } from '@/stores/toast-store';
import { isBackendConfigured, formatRelativeTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { STADIUM_CHANT_CHIPS } from '@/lib/india-cricket';

export function FanChat({
  matchId,
  messages,
}: {
  matchId: string;
  messages: ChatMessageItem[];
}) {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const addChatMessage = useLiveMatchStore((s) => s.addChatMessage);
  const setChatHistory = useLiveMatchStore((s) => s.setChatHistory);
  const pushToast = useToastStore((s) => s.push);

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [cloudRealtimeMode, setCloudRealtimeMode] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);

  // Cloud / mobile fallback: hydrate history from /api/chat and subscribe to Supabase Realtime Broadcast
  useEffect(() => {
    if (isBackendConfigured()) {
      setCloudRealtimeMode(false);
      return;
    }

    setCloudRealtimeMode(true);
    let active = true;

    void api
      .getChat(matchId)
      .then(({ messages: history }) => {
        if (active && history.length > 0) {
          setChatHistory(matchId, history);
        }
      })
      .catch(() => {});

    if (!supabaseClient) {
      return () => {
        active = false;
      };
    }

    const channel = supabaseClient.channel(`krikbuzz-chat:${matchId}`, {
      config: { broadcast: { self: false } },
    });
    channelRef.current = channel;

    channel
      .on('broadcast', { event: 'chat_message' }, (payload) => {
        const incoming = payload?.payload as ChatMessageItem | undefined;
        if (incoming && typeof incoming.id === 'string' && typeof incoming.text === 'string') {
          addChatMessage(matchId, incoming);
        }
      })
      .subscribe((status) => {
        if (active) {
          setRealtimeConnected(status === 'SUBSCRIBED');
        }
      });

    return () => {
      active = false;
      setRealtimeConnected(false);
      channelRef.current = null;
      void supabaseClient?.removeChannel(channel);
    };
  }, [matchId, addChatMessage, setChatHistory]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  async function sendText(raw: string) {
    if (!token || !raw.trim()) return;
    setSending(true);
    setInlineError(null);
    try {
      const { message } = await api.sendChat(matchId, token, raw.trim());
      addChatMessage(matchId, message);
      if (cloudRealtimeMode && channelRef.current) {
        void channelRef.current.send({
          type: 'broadcast',
          event: 'chat_message',
          payload: message,
        });
      }
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        setInlineError(err.message);
        pushToast({
          title:
            err.status === 422
              ? 'Blocked by AI Moderation'
              : err.status === 429
                ? 'Slow down!'
                : err.status === 401
                  ? 'Please sign in again'
                  : 'Chat error',
          description: err.message,
          variant: err.status === 429 ? 'warning' : 'error',
        });
      } else {
        setInlineError('Could not send message.');
      }
    } finally {
      setSending(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await sendText(text);
  }

  return (
    <section
      aria-label="Live fan chat"
      className="glass-panel-dark flex h-[min(68dvh,560px)] min-h-[380px] flex-col overflow-hidden lg:h-[520px]"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#FDE047]" />
          <h3 className="text-xs font-black uppercase tracking-[0.16em] text-white">
            Fan Arena Chat
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {cloudRealtimeMode ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#22C55E]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#86EFAC]">
              <Radio className={`h-2.5 w-2.5 ${realtimeConnected ? 'animate-pulse' : ''}`} />
              {realtimeConnected ? 'Cloud Live' : 'Connecting…'}
            </span>
          ) : null}
          <span className="rounded-full bg-[#22C55E]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#86EFAC]">
            AI Moderated
          </span>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 space-y-3 overflow-y-auto px-5 py-4"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-sm font-bold text-white/80">Quiet stands right now.</p>
            <p className="mt-1 text-xs text-[#A3A3A3]">
              Drop the first cheer for the live match!
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-black text-[#FDE047]">
                {m.userName.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1 rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 py-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[11px] font-extrabold text-[#FDE047]">
                    {m.userName}
                    {m.userRole === 'admin' ? (
                      <span className="ml-1.5 rounded bg-[#EF4444]/30 px-1.5 py-0.5 text-[9px] uppercase text-[#FCA5A5]">
                        Mod
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-[10px] text-[#A3A3A3]">
                    {formatRelativeTime(m.createdAt)}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-sm text-white/90">{m.text}</p>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="border-t border-white/10 p-4">
        {inlineError ? (
          <div
            role="alert"
            className="mb-2 flex items-center gap-2 rounded-2xl border border-[#EF4444]/40 bg-[#EF4444]/15 px-3 py-2 text-[11px] font-semibold text-[#FCA5A5]"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{inlineError}</span>
          </div>
        ) : null}

        {user ? (
          <div className="space-y-2.5">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {STADIUM_CHANT_CHIPS.map((chant) => (
                <button
                  key={chant}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendText(chant)}
                  className="min-h-[34px] shrink-0 rounded-full border border-[#FDE047]/30 bg-[#FDE047]/10 px-3 py-1.5 text-[11px] font-bold text-[#FDE047] transition hover:bg-[#FDE047] hover:text-[#0A0A0A] disabled:opacity-50"
                >
                  {chant}
                </button>
              ))}
            </div>
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <Input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Join the chai-time banter… (5 msgs / 10s)"
                maxLength={400}
                aria-label="Chat message"
                className="h-11 rounded-full"
              />
              <Button
                type="submit"
                size="icon"
                disabled={sending || !text.trim()}
                aria-label="Send message"
                className="h-11 w-11 shrink-0"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[#A3A3A3]">Log in to join the live chat.</span>
            <Button asChild size="sm">
              <Link href="/auth/login">Sign In</Link>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
