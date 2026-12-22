import {
  CHAT_RATE_LIMIT_MAX_MESSAGES,
  CHAT_RATE_LIMIT_WINDOW_MS,
  type AuthUser,
  type ChatMessageItem,
} from '@krikbuzz/shared';
import type { DatabaseClient } from '../../db/client.js';
import type { RedisBusService } from '../../redis/client.js';
import type { ModerationService } from '../moderation/moderation.service.js';
import { sanitizeChatText } from '../moderation/moderation.service.js';
import { AppError } from '../../middleware/errors.js';
import { metrics } from '../../config/metrics.js';

export class ChatService {
  constructor(
    private readonly db: DatabaseClient,
    private readonly redis: RedisBusService,
    private readonly moderation: ModerationService,
  ) {}

  async listMessages(matchId: string, limit = 60): Promise<ChatMessageItem[]> {
    const res = await this.db.query<{
      id: string;
      match_id: string;
      user_id: string;
      user_name: string;
      user_role: 'fan' | 'admin';
      avatar_url: string | null;
      text: string;
      moderation_status: 'approved' | 'rejected' | 'flagged';
      created_at: Date | string;
    }>(
      `SELECT
         c.id, c.match_id, c.user_id, p.name AS user_name, p.role AS user_role,
         p.avatar_url, c.text, c.moderation_status, c.created_at
       FROM public.chat_messages c
       JOIN public.profiles p ON p.id = c.user_id
       WHERE c.match_id = $1 AND c.moderation_status = 'approved'
       ORDER BY c.created_at DESC
       LIMIT $2`,
      [matchId, limit],
    );

    return res.rows.reverse().map((r) => ({
      id: r.id,
      matchId: r.match_id,
      userId: r.user_id,
      userName: r.user_name,
      userRole: r.user_role,
      avatarUrl: r.avatar_url,
      text: r.text,
      moderationStatus: r.moderation_status,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));
  }

  async postMessage(input: {
    matchId: string;
    user: AuthUser;
    rawText: string;
  }): Promise<ChatMessageItem> {
    // 1. Verify match exists
    const matchRes = await this.db.query<{ id: string }>(
      'SELECT id FROM public.matches WHERE id = $1',
      [input.matchId],
    );
    if (matchRes.rows.length === 0) {
      throw new AppError(404, `Match '${input.matchId}' not found`, 'MATCH_NOT_FOUND');
    }

    // 2. Enforce distributed rate limit: max 5 messages per 10 seconds per user
    const rl = await this.redis.checkRateLimit(
      `krikbuzz:rl:chat:${input.user.id}`,
      CHAT_RATE_LIMIT_MAX_MESSAGES,
      CHAT_RATE_LIMIT_WINDOW_MS,
    );
    if (!rl.allowed) {
      metrics.rateLimitHitsTotal.inc({ scope: 'chat' });
      throw new AppError(
        429,
        `Rate limit exceeded. Max ${CHAT_RATE_LIMIT_MAX_MESSAGES} messages per 10 seconds.`,
        'RATE_LIMITED',
        { retryAfterMs: rl.retryAfterMs },
      );
    }

    // 3. Sanitize input for XSS safety
    const cleanText = sanitizeChatText(input.rawText);
    if (!cleanText) {
      throw new AppError(400, 'Message cannot be empty', 'EMPTY_MESSAGE');
    }

    // 4. AI + deterministic safety moderation
    const decision = await this.moderation.checkMessage(cleanText);
    if (!decision.allowed) {
      metrics.moderationTotal.inc({ outcome: 'rejected' });
      await this.db.query(
        `INSERT INTO public.chat_messages (match_id, user_id, text, moderation_status, moderation_reason)
         VALUES ($1, $2, $3, 'rejected', $4)`,
        [input.matchId, input.user.id, cleanText.slice(0, 400), decision.reason],
      );
      await this.db.query(
        `INSERT INTO public.audit_logs (actor_id, action, resource_type, resource_id, metadata)
         VALUES ($1, 'chat_rejected', 'match', $2, $3::jsonb)`,
        [
          input.user.id,
          input.matchId,
          JSON.stringify({ category: decision.category, source: decision.source }),
        ],
      );
      // Rejected messages MUST return HTTP 422 and NEVER broadcast
      throw new AppError(
        422,
        `Message rejected by moderation: ${decision.reason}`,
        'MODERATION_REJECTED',
        { category: decision.category },
      );
    }

    // 5. Persist approved message
    metrics.moderationTotal.inc({ outcome: 'approved' });
    const inserted = await this.db.query<{
      id: string;
      created_at: Date | string;
    }>(
      `INSERT INTO public.chat_messages (match_id, user_id, text, moderation_status)
       VALUES ($1, $2, $3, 'approved')
       RETURNING id, created_at`,
      [input.matchId, input.user.id, cleanText],
    );
    const row = inserted.rows[0]!;
    const createdAt =
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at);

    const item: ChatMessageItem = {
      id: row.id,
      matchId: input.matchId,
      userId: input.user.id,
      userName: input.user.name,
      userRole: input.user.role,
      avatarUrl: input.user.avatarUrl,
      text: cleanText,
      moderationStatus: 'approved',
      createdAt,
    };

    // 6. Broadcast accepted message via Redis Pub/Sub
    await this.redis.publishMatchEvent(input.matchId, {
      type: 'chat',
      matchId: input.matchId,
      id: item.id,
      userId: item.userId,
      userName: item.userName,
      userRole: item.userRole,
      avatarUrl: item.avatarUrl,
      text: item.text,
      createdAt: item.createdAt,
    });

    return item;
  }
}
