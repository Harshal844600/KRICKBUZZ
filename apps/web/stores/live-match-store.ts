'use client';

import { create } from 'zustand';
import type {
  BallEvent,
  ChatMessageItem,
  CommentaryItem,
  InningsSummaryData,
  LeaderboardEntry,
  MatchScoreboard,
} from '@krikbuzz/shared';

export type ConnectionState =
  | 'idle'
  | 'connecting'
  | 'replaying'
  | 'live'
  | 'reconnecting'
  | 'offline';

interface MatchLiveBucket {
  scoreboard: MatchScoreboard | null;
  balls: BallEvent[];
  latestLiveBall: BallEvent | null;
  seenSeqs: Record<number, true>;
  lastSeq: number;
  commentaryBySeq: Record<number, CommentaryItem>;
  chat: ChatMessageItem[];
  seenChatIds: Record<string, true>;
  leaderboard: LeaderboardEntry[];
  summaries: InningsSummaryData[];
  connectionState: ConnectionState;
  lastSystemNotice: string | null;
  lastUpdatedAt: string | null;
}

const emptyBucket = (): MatchLiveBucket => ({
  scoreboard: null,
  balls: [],
  latestLiveBall: null,
  seenSeqs: {},
  lastSeq: 0,
  commentaryBySeq: {},
  chat: [],
  seenChatIds: {},
  leaderboard: [],
  summaries: [],
  connectionState: 'idle',
  lastSystemNotice: null,
  lastUpdatedAt: null,
});

interface LiveMatchStore {
  matches: Record<string, MatchLiveBucket>;
  setConnectionState: (matchId: string, state: ConnectionState) => void;
  hydrateMatch: (
    matchId: string,
    payload: {
      scoreboard: MatchScoreboard;
      commentary?: CommentaryItem[];
      chat?: ChatMessageItem[];
      leaderboard?: LeaderboardEntry[];
      summaries?: InningsSummaryData[];
    },
  ) => void;
  setScoreboard: (matchId: string, scoreboard: MatchScoreboard) => void;
  addBall: (matchId: string, ball: BallEvent) => void;
  upsertCommentary: (matchId: string, item: CommentaryItem) => void;
  addChatMessage: (matchId: string, msg: ChatMessageItem) => void;
  setChatHistory: (matchId: string, messages: ChatMessageItem[]) => void;
  setLeaderboard: (matchId: string, entries: LeaderboardEntry[]) => void;
  addSummary: (matchId: string, summary: InningsSummaryData) => void;
  setSystemNotice: (matchId: string, message: string) => void;
}

export const useLiveMatchStore = create<LiveMatchStore>((set) => ({
  matches: {},

  setConnectionState: (matchId, connectionState) =>
    set((s) => ({
      matches: {
        ...s.matches,
        [matchId]: {
          ...(s.matches[matchId] ?? emptyBucket()),
          connectionState,
        },
      },
    })),

  hydrateMatch: (matchId, payload) =>
    set((s) => {
      const prev = s.matches[matchId] ?? emptyBucket();
      const seenSeqs: Record<number, true> = { ...prev.seenSeqs };
      const ballMap = new Map<number, BallEvent>();
      for (const b of prev.balls) ballMap.set(b.seq, b);
      for (const b of payload.scoreboard.recentBalls) {
        ballMap.set(b.seq, b);
        seenSeqs[b.seq] = true;
      }
      const mergedBalls = [...ballMap.values()].sort((a, b) => b.seq - a.seq).slice(0, 60);
      const maxSeq = Math.max(prev.lastSeq, payload.scoreboard.lastSeq);

      const commentaryBySeq = { ...prev.commentaryBySeq };
      for (const c of payload.commentary ?? []) {
        commentaryBySeq[c.seq] = c;
      }

      const seenChatIds = { ...prev.seenChatIds };
      const chatList = [...prev.chat];
      for (const m of payload.chat ?? []) {
        if (!seenChatIds[m.id]) {
          seenChatIds[m.id] = true;
          chatList.push(m);
        }
      }
      chatList.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

      return {
        matches: {
          ...s.matches,
          [matchId]: {
            ...prev,
            scoreboard: payload.scoreboard,
            balls: mergedBalls,
            seenSeqs,
            lastSeq: maxSeq,
            commentaryBySeq,
            chat: chatList.slice(-120),
            seenChatIds,
            leaderboard: payload.leaderboard ?? prev.leaderboard,
            summaries: payload.summaries ?? prev.summaries,
            lastUpdatedAt: new Date().toISOString(),
          },
        },
      };
    }),

  setScoreboard: (matchId, scoreboard) =>
    set((s) => {
      const prev = s.matches[matchId] ?? emptyBucket();
      return {
        matches: {
          ...s.matches,
          [matchId]: {
            ...prev,
            scoreboard,
            lastSeq: Math.max(prev.lastSeq, scoreboard.lastSeq),
            lastUpdatedAt: new Date().toISOString(),
          },
        },
      };
    }),

  addBall: (matchId, ball) =>
    set((s) => {
      const prev = s.matches[matchId] ?? emptyBucket();
      if (prev.seenSeqs[ball.seq]) return s;
      const seenSeqs = { ...prev.seenSeqs, [ball.seq]: true as const };
      const balls = [ball, ...prev.balls].sort((a, b) => b.seq - a.seq).slice(0, 60);
      const isFreshLive = !ball.replayed && prev.connectionState === 'live';
      return {
        matches: {
          ...s.matches,
          [matchId]: {
            ...prev,
            balls,
            latestLiveBall: isFreshLive ? ball : prev.latestLiveBall,
            seenSeqs,
            lastSeq: Math.max(prev.lastSeq, ball.seq),
            lastUpdatedAt: new Date().toISOString(),
          },
        },
      };
    }),

  upsertCommentary: (matchId, item) =>
    set((s) => {
      const prev = s.matches[matchId] ?? emptyBucket();
      return {
        matches: {
          ...s.matches,
          [matchId]: {
            ...prev,
            commentaryBySeq: {
              ...prev.commentaryBySeq,
              [item.seq]: item,
            },
          },
        },
      };
    }),

  addChatMessage: (matchId, msg) =>
    set((s) => {
      const prev = s.matches[matchId] ?? emptyBucket();
      if (prev.seenChatIds[msg.id]) return s;
      return {
        matches: {
          ...s.matches,
          [matchId]: {
            ...prev,
            chat: [...prev.chat, msg].slice(-120),
            seenChatIds: { ...prev.seenChatIds, [msg.id]: true as const },
          },
        },
      };
    }),

  setChatHistory: (matchId, messages) =>
    set((s) => {
      const prev = s.matches[matchId] ?? emptyBucket();
      const seenChatIds = { ...prev.seenChatIds };
      const merged = [...prev.chat];
      for (const m of messages) {
        if (!seenChatIds[m.id]) {
          seenChatIds[m.id] = true;
          merged.push(m);
        }
      }
      merged.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      return {
        matches: {
          ...s.matches,
          [matchId]: {
            ...prev,
            chat: merged.slice(-120),
            seenChatIds,
          },
        },
      };
    }),

  setLeaderboard: (matchId, leaderboard) =>
    set((s) => ({
      matches: {
        ...s.matches,
        [matchId]: {
          ...(s.matches[matchId] ?? emptyBucket()),
          leaderboard,
        },
      },
    })),

  addSummary: (matchId, summary) =>
    set((s) => {
      const prev = s.matches[matchId] ?? emptyBucket();
      const filtered = prev.summaries.filter(
        (x) => !(x.cycle === summary.cycle && x.inningsNumber === summary.inningsNumber),
      );
      return {
        matches: {
          ...s.matches,
          [matchId]: {
            ...prev,
            summaries: [summary, ...filtered].slice(0, 10),
          },
        },
      };
    }),

  setSystemNotice: (matchId, lastSystemNotice) =>
    set((s) => ({
      matches: {
        ...s.matches,
        [matchId]: {
          ...(s.matches[matchId] ?? emptyBucket()),
          lastSystemNotice,
        },
      },
    })),
}));
