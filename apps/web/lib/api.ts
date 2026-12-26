import type {
  AdminTelemetry,
  AskMatchResponse,
  AuthResponse,
  AuthUser,
  BallEvent,
  ChatMessageItem,
  CommentaryItem,
  InningsSummaryData,
  LeaderboardEntry,
  MatchListItem,
  MatchScoreboard,
  PredictionBucket,
  PredictionRecord,
} from '@krikbuzz/shared';
import { getApiBaseUrl, isBackendConfigured } from './utils';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

async function apiFetch<T>(
  path: string,
  options?: RequestInit & { token?: string | null; timeoutMs?: number },
): Promise<T> {
  const { token, headers, timeoutMs = 10_000, ...rest } = options ?? {};
  const baseUrl = getApiBaseUrl();
  if (typeof window !== 'undefined' && (!baseUrl || !isBackendConfigured())) {
    throw new ApiError(
      0,
      'This feature requires the live API server, which is currently offline.',
      'BACKEND_UNCONFIGURED',
    );
  }
  const url = `${baseUrl}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers ?? {}),
      },
      cache: 'no-store',
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const msg = isAbort
      ? 'Server took too long to respond. Please check your connection and try again.'
      : isBackendConfigured()
        ? 'Cannot reach the Krikbuzz API server. Please check your internet connection or try again shortly.'
        : 'This feature is temporarily unavailable in standalone mode.';
    throw new ApiError(0, msg, isAbort ? 'TIMEOUT' : 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {};
    }
  }

  if (!res.ok) {
    throw new ApiError(
      res.status,
      typeof json.error === 'string' ? json.error : `Request failed (${res.status})`,
      typeof json.code === 'string' ? json.code : undefined,
      json.details,
    );
  }
  return json as T;
}

export const api = {
  // Auth
  signup: (body: { email: string; password: string; name: string }) =>
    apiFetch<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (body: { email: string; password: string }) =>
    apiFetch<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  refresh: (refreshToken: string) =>
    apiFetch<AuthResponse>('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }),

  logout: (token: string | null) =>
    typeof window !== 'undefined' && !isBackendConfigured()
      ? Promise.resolve({ ok: true })
      : apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST', token }),

  me: (token: string) => apiFetch<{ user: AuthUser }>('/api/auth/me', { token }),

  updateProfile: (token: string, body: { name?: string; avatarUrl?: string | null }) =>
    apiFetch<{ user: AuthUser }>('/api/auth/me', {
      method: 'PATCH',
      token,
      body: JSON.stringify(body),
    }),

  // Matches (automatically falls back to same-origin Vercel /api/live-scores RSS route when Express API is unreachable!)
  listMatches: async (): Promise<{
    matches: MatchListItem[];
    realFeedConfigured?: boolean;
    realFeedSource?: 'cricketdata_api' | 'espncricinfo_rss' | 'none';
    realFeedUpdatedAt?: string | null;
    showOnlyReal?: boolean;
    source?: string;
  }> => {
    const fetchVercelRss = async () => {
      const res = await fetch('/api/live-scores', { cache: 'no-store' });
      if (!res.ok) {
        throw new ApiError(res.status, 'Unable to load live cricket scores right now.');
      }
      return (await res.json()) as {
        matches: MatchListItem[];
        realFeedConfigured?: boolean;
        realFeedSource?: 'cricketdata_api' | 'espncricinfo_rss' | 'none';
        realFeedUpdatedAt?: string | null;
        showOnlyReal?: boolean;
        source?: string;
      };
    };

    if (!isBackendConfigured() && typeof window !== 'undefined') {
      return fetchVercelRss();
    }

    try {
      return await apiFetch<{
        matches: MatchListItem[];
        realFeedConfigured?: boolean;
        realFeedSource?: 'cricketdata_api' | 'espncricinfo_rss' | 'none';
        realFeedUpdatedAt?: string | null;
        showOnlyReal?: boolean;
        source?: string;
      }>('/api/matches');
    } catch (err) {
      if (typeof window !== 'undefined' && err instanceof ApiError && err.status === 0) {
        return fetchVercelRss();
      }
      throw err;
    }
  },

  getRealSquad: async (matchOrApiId: string) => {
    type SquadRes = {
      squads: Array<{
        teamName: string;
        shortName: string;
        players: Array<{ id: string; name: string; role: string }>;
      }>;
    };
    const isRss = matchOrApiId.startsWith('rss:');
    const normalizedId =
      isRss || matchOrApiId.startsWith('real:') ? matchOrApiId : `real:${matchOrApiId}`;
    const rawApiId = normalizedId.startsWith('real:') ? normalizedId.slice(5) : null;
    const fetchVercel = async () => {
      const res = await fetch(
        `/api/live-scores/${encodeURIComponent(normalizedId)}?includeSquad=1`,
        { cache: 'no-store' },
      );
      if (!res.ok) return { squads: [] };
      const data = (await res.json()) as SquadRes;
      return { squads: data.squads ?? [] };
    };
    if (isRss || (!isBackendConfigured() && typeof window !== 'undefined')) return fetchVercel();
    try {
      return await apiFetch<SquadRes>(
        `/api/matches/real/${encodeURIComponent(rawApiId ?? matchOrApiId)}/squad`,
      );
    } catch (err) {
      if (typeof window !== 'undefined' && err instanceof ApiError && err.status === 0) {
        return fetchVercel();
      }
      throw err;
    }
  },

  getRealScorecard: async (matchOrApiId: string) => {
    type ScorecardRes = {
      scorecard: {
        id: string;
        name: string;
        status: string;
        venue: string;
        toss?: string | null;
        score: Array<{ r: number; w: number; o: number; inning: string }>;
        innings: Array<{
          inning: string;
          batting: Array<{
            name: string;
            dismissal: string;
            r: number;
            b: number;
            fours: number;
            sixes: number;
            sr: number;
          }>;
          bowling: Array<{
            name: string;
            o: string;
            m: number;
            r: number;
            w: number;
            eco: number;
          }>;
          totals?: { r: number; w: number; o: string };
        }>;
      } | null;
      reason?: string;
      configured?: boolean;
    };
    const isRss = matchOrApiId.startsWith('rss:');
    const normalizedId =
      isRss || matchOrApiId.startsWith('real:') ? matchOrApiId : `real:${matchOrApiId}`;
    const rawApiId = normalizedId.startsWith('real:') ? normalizedId.slice(5) : null;
    const fetchVercel = async () => {
      const res = await fetch(`/api/live-scores/${encodeURIComponent(normalizedId)}`);
      if (!res.ok) return { scorecard: null, reason: 'upstream_error' };
      const data = (await res.json()) as ScorecardRes;
      return {
        scorecard: data.scorecard ?? null,
        reason: data.reason,
        configured: data.configured,
      };
    };
    if (isRss || (!isBackendConfigured() && typeof window !== 'undefined')) return fetchVercel();
    try {
      return await apiFetch<ScorecardRes>(
        `/api/matches/real/${encodeURIComponent(rawApiId ?? matchOrApiId)}/scorecard`,
      );
    } catch (err) {
      if (typeof window !== 'undefined' && err instanceof ApiError && err.status === 0) {
        return fetchVercel();
      }
      throw err;
    }
  },

  getMatch: (matchId: string) =>
    apiFetch<{
      scoreboard: MatchScoreboard;
      simulator: {
        matchId: string;
        running: boolean;
        intervalMs: number;
        cycle: number;
        lastSeq: number;
        lastTickAt: string | null;
        leaseMode: 'redis' | 'postgres';
      };
    }>(`/api/matches/${encodeURIComponent(matchId)}`),

  getBallsSince: (matchId: string, since: number) =>
    apiFetch<{ balls: BallEvent[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`,
    ),

  getCommentary: (matchId: string, limit = 40) =>
    apiFetch<{ commentary: CommentaryItem[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/commentary?limit=${limit}`,
    ),

  getSummaries: (matchId: string) =>
    apiFetch<{ summaries: InningsSummaryData[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/summaries`,
    ),

  // Predictions
  getMatchPredictions: (matchId: string, token: string) =>
    apiFetch<{ predictions: PredictionRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      { token },
    ),

  submitPrediction: (
    matchId: string,
    token: string,
    body: { innings: number; over: number; bucket: PredictionBucket },
  ) =>
    apiFetch<{ prediction: PredictionRecord }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      { method: 'POST', token, body: JSON.stringify(body) },
    ),

  // Leaderboard
  getLeaderboard: (matchId: string, page = 1, limit = 50) =>
    apiFetch<{
      entries: LeaderboardEntry[];
      total: number;
      page: number;
      limit: number;
    }>(`/api/matches/${encodeURIComponent(matchId)}/leaderboard?page=${page}&limit=${limit}`),

  // Chat (automatically falls back to same-origin /api/chat + Supabase Realtime when Express API isn't attached)
  getChat: async (matchId: string): Promise<{ messages: ChatMessageItem[] }> => {
    const fetchCloudChat = async () => {
      const res = await fetch(`/api/chat?matchId=${encodeURIComponent(matchId)}`, {
        cache: 'no-store',
      });
      if (!res.ok) return { messages: [] };
      const data = (await res.json()) as { messages?: ChatMessageItem[] };
      return { messages: data.messages ?? [] };
    };
    if (typeof window !== 'undefined' && !isBackendConfigured()) {
      return fetchCloudChat();
    }
    try {
      return await apiFetch<{ messages: ChatMessageItem[] }>(
        `/api/matches/${encodeURIComponent(matchId)}/chat`,
      );
    } catch (err) {
      if (typeof window !== 'undefined' && err instanceof ApiError && err.status === 0) {
        return fetchCloudChat();
      }
      throw err;
    }
  },

  sendChat: async (
    matchId: string,
    token: string,
    text: string,
  ): Promise<{ message: ChatMessageItem; persisted?: boolean }> => {
    const sendCloudChat = async () => {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ matchId, text }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new ApiError(
          res.status,
          typeof json.error === 'string' ? json.error : 'Could not send message.',
          typeof json.code === 'string' ? json.code : undefined,
        );
      }
      return json as { message: ChatMessageItem; persisted?: boolean };
    };
    if (typeof window !== 'undefined' && !isBackendConfigured()) {
      return sendCloudChat();
    }
    try {
      return await apiFetch<{ message: ChatMessageItem }>(
        `/api/matches/${encodeURIComponent(matchId)}/chat`,
        { method: 'POST', token, body: JSON.stringify({ text }) },
      );
    } catch (err) {
      if (typeof window !== 'undefined' && err instanceof ApiError && err.status === 0) {
        return sendCloudChat();
      }
      throw err;
    }
  },

  // Ask AI (falls back to same-origin grounded /api/ask when Express API isn't attached)
  askMatch: async (matchId: string, question: string): Promise<AskMatchResponse> => {
    const askCloud = async () => {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ matchId, question }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new ApiError(
          res.status,
          typeof json.error === 'string' ? json.error : 'Unable to reach Ask the Match AI.',
        );
      }
      return json as unknown as AskMatchResponse;
    };
    if (typeof window !== 'undefined' && !isBackendConfigured()) {
      return askCloud();
    }
    try {
      return await apiFetch<AskMatchResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question }),
      });
    } catch (err) {
      if (typeof window !== 'undefined' && err instanceof ApiError && err.status === 0) {
        return askCloud();
      }
      throw err;
    }
  },

  // User stats
  getMyPredictions: (token: string) =>
    apiFetch<{ predictions: PredictionRecord[] }>('/api/users/me/predictions', { token }),

  getMyStats: (token: string) =>
    apiFetch<{
      stats: {
        totalPoints: number;
        totalPredictions: number;
        scoredPredictions: number;
        correctPredictions: number;
        adjacentPredictions: number;
        accuracyPercent: number;
      };
      demoRank: number | null;
    }>('/api/users/me/stats', { token }),

  // Admin
  getAdminTelemetry: (token: string) =>
    apiFetch<AdminTelemetry>('/api/admin/telemetry', { token }),

  getAdminAuditLogs: (token: string) =>
    apiFetch<{
      logs: Array<{
        id: string;
        action: string;
        resource_type: string;
        resource_id: string | null;
        metadata: Record<string, unknown>;
        created_at: string;
        actor_name: string | null;
      }>;
    }>('/api/admin/audit-logs', { token }),

  controlSimulator: (
    matchId: string,
    token: string,
    action: 'start' | 'stop' | 'restart' | 'step',
    intervalMs?: number,
  ) =>
    apiFetch<{ status: string }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      { method: 'POST', token, body: JSON.stringify({ action, intervalMs }) },
    ),
};
