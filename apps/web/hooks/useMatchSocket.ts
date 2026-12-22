'use client';

import { useEffect, useRef } from 'react';
import type { ServerWsEvent } from '@krikbuzz/shared';
import { api } from '@/lib/api';
import { getWsBaseUrl, isBackendConfigured } from '@/lib/utils';
import { useLiveMatchStore } from '@/stores/live-match-store';

/**
 * Reliable WebSocket hook with:
 * - Initial HTTP hydration (scoreboard, commentary, chat, leaderboard, summaries)
 * - WS subscription using ?matchId=<id>&since=<lastSeq>
 * - Strict sequence deduplication and out-of-order/gap HTTP reconciliation
 * - Exponential backoff with jitter on reconnect
 * - Periodic ping heartbeat & graceful cleanup
 */
export function useMatchSocket(matchId: string) {
  const lastSeqRef = useRef<number>(0);
  const attemptRef = useRef<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const disposedRef = useRef(false);

  const hydrateMatch = useLiveMatchStore((s) => s.hydrateMatch);
  const setConnectionState = useLiveMatchStore((s) => s.setConnectionState);
  const setScoreboard = useLiveMatchStore((s) => s.setScoreboard);
  const addBall = useLiveMatchStore((s) => s.addBall);
  const upsertCommentary = useLiveMatchStore((s) => s.upsertCommentary);
  const addChatMessage = useLiveMatchStore((s) => s.addChatMessage);
  const setLeaderboard = useLiveMatchStore((s) => s.setLeaderboard);
  const addSummary = useLiveMatchStore((s) => s.addSummary);
  const setSystemNotice = useLiveMatchStore((s) => s.setSystemNotice);

  useEffect(() => {
    disposedRef.current = false;
    lastSeqRef.current = 0;
    attemptRef.current = 0;

    async function reconcileGap(fromSeq: number) {
      try {
        const { balls } = await api.getBallsSince(matchId, fromSeq);
        for (const ball of balls) {
          addBall(matchId, ball);
          if (ball.seq > lastSeqRef.current) lastSeqRef.current = ball.seq;
        }
      } catch {
        // Reconnect loop handles persistent outages
      }
    }

    function scheduleReconnect() {
      if (disposedRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setConnectionState(matchId, 'offline');
        return;
      }
      attemptRef.current += 1;
      const base = Math.min(30_000, 500 * Math.pow(2, Math.min(attemptRef.current, 6)));
      const jitter = Math.floor(base * (0.5 + Math.random() * 0.5));
      setConnectionState(matchId, 'reconnecting');
      reconnectTimerRef.current = setTimeout(connect, jitter);
    }

    function connect() {
      if (disposedRef.current) return;
      if (!isBackendConfigured()) {
        setConnectionState(matchId, 'offline');
        return;
      }
      const wsBase = getWsBaseUrl();
      const sinceParam = lastSeqRef.current > 0 ? `&since=${lastSeqRef.current}` : '';
      const url = `${wsBase}?matchId=${encodeURIComponent(matchId)}${sinceParam}`;
      setConnectionState(matchId, lastSeqRef.current > 0 ? 'replaying' : 'connecting');

      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        setConnectionState(matchId, 'offline');
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        attemptRef.current = 0;
        if (pingTimerRef.current) clearInterval(pingTimerRef.current);
        pingTimerRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20_000);
      };

      ws.onmessage = (evt) => {
        try {
          const event = JSON.parse(String(evt.data)) as ServerWsEvent;
          switch (event.type) {
            case 'ball': {
              // Gap detection -> trigger HTTP reconciliation
              if (lastSeqRef.current > 0 && event.seq > lastSeqRef.current + 1) {
                void reconcileGap(lastSeqRef.current);
              }
              addBall(matchId, event);
              if (event.seq > lastSeqRef.current) {
                lastSeqRef.current = event.seq;
              }
              break;
            }
            case 'scoreboard':
              setScoreboard(matchId, event.scoreboard);
              break;
            case 'commentary':
              upsertCommentary(matchId, {
                id: `${event.ballId}`,
                ballId: event.ballId,
                matchId: event.matchId,
                seq: event.seq,
                cycle: event.cycle,
                commentary: event.commentary,
                generationStatus: event.status,
                provider: event.provider,
                createdAt: event.timestamp,
              });
              break;
            case 'chat':
              addChatMessage(matchId, {
                id: event.id,
                matchId: event.matchId,
                userId: event.userId,
                userName: event.userName,
                userRole: event.userRole,
                avatarUrl: event.avatarUrl,
                text: event.text,
                moderationStatus: 'approved',
                createdAt: event.createdAt,
              });
              break;
            case 'leaderboard':
              setLeaderboard(matchId, event.entries);
              break;
            case 'innings_summary':
              addSummary(matchId, event.summary);
              break;
            case 'system':
              if (event.event === 'connected' || event.event === 'replay_complete') {
                if (typeof event.lastSeq === 'number' && event.lastSeq > lastSeqRef.current) {
                  lastSeqRef.current = event.lastSeq;
                }
                setConnectionState(matchId, 'live');
              } else if (
                event.event === 'cycle_started' ||
                event.event === 'innings_completed' ||
                event.event === 'innings_started' ||
                event.event === 'match_completed'
              ) {
                setSystemNotice(matchId, event.message);
                void api
                  .getMatch(matchId)
                  .then(({ scoreboard }) => hydrateMatch(matchId, { scoreboard }))
                  .catch(() => {});
              }
              break;
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (pingTimerRef.current) {
          clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        if (!disposedRef.current) {
          scheduleReconnect();
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    async function init() {
      if (!isBackendConfigured()) {
        setConnectionState(matchId, 'offline');
        return;
      }
      try {
        const [matchRes, commRes, chatRes, lbRes, sumRes] = await Promise.all([
          api.getMatch(matchId),
          api.getCommentary(matchId, 40),
          api.getChat(matchId),
          api.getLeaderboard(matchId, 1, 50),
          api.getSummaries(matchId),
        ]);
        if (disposedRef.current) return;
        hydrateMatch(matchId, {
          scoreboard: matchRes.scoreboard,
          commentary: commRes.commentary,
          chat: chatRes.messages,
          leaderboard: lbRes.entries,
          summaries: sumRes.summaries,
        });
        lastSeqRef.current = matchRes.scoreboard.lastSeq;
      } catch {
        // Still attempt WS connection if REST briefly unavailable
      }
      if (!disposedRef.current) {
        connect();
      }
    }

    void init();

    const onOnline = () => {
      if (!disposedRef.current && (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN)) {
        attemptRef.current = 0;
        connect();
      }
    };
    const onOffline = () => setConnectionState(matchId, 'offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      disposedRef.current = true;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (pingTimerRef.current) clearInterval(pingTimerRef.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [
    matchId,
    hydrateMatch,
    setConnectionState,
    setScoreboard,
    addBall,
    upsertCommentary,
    addChatMessage,
    setLeaderboard,
    addSummary,
    setSystemNotice,
  ]);
}
