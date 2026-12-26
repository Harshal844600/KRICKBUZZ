import { NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  CHAT_RATE_LIMIT_MAX_MESSAGES,
  type ChatMessageItem,
} from '@krikbuzz/shared';
import {
  checkDistributedRateLimit,
  deterministicModeration,
  runOptionalAiModeration,
  sanitizeChatText,
} from '@/lib/chat-safety';

export const dynamic = 'force-dynamic';

const chatPostSchema = z.object({
  matchId: z.string().trim().min(1).max(80).default('demo'),
  text: z.string().trim().min(1, 'Message cannot be empty').max(400, 'Message max length is 400 characters'),
});

function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return { url, anonKey, serviceKey };
}

export async function GET(req: Request) {
  const { url, anonKey, serviceKey } = getSupabaseEnv();
  const reqUrl = new URL(req.url);
  const matchId = (reqUrl.searchParams.get('matchId') ?? 'demo').trim() || 'demo';

  if (!url || !anonKey) {
    return NextResponse.json(
      { messages: [], source: 'realtime_only' },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const db = createSupabaseClient(url, serviceKey || anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await db
      .from('chat_messages')
      .select('id, match_id, user_id, text, moderation_status, created_at')
      .eq('match_id', matchId)
      .eq('moderation_status', 'approved')
      .order('created_at', { ascending: false })
      .limit(60);

    if (error || !Array.isArray(data)) {
      return NextResponse.json(
        { messages: [], source: 'realtime_only' },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const userIds = Array.from(new Set(data.map((r) => String(r.user_id))));
    const profileMap = new Map<string, { name: string; role: 'fan' | 'admin'; avatar_url: string | null }>();
    if (userIds.length > 0 && serviceKey) {
      const { data: profiles } = await db
        .from('profiles')
        .select('id, name, role, avatar_url')
        .in('id', userIds);
      if (Array.isArray(profiles)) {
        for (const p of profiles) {
          profileMap.set(String(p.id), {
            name: String(p.name ?? 'Cricket Fan'),
            role: p.role === 'admin' ? 'admin' : 'fan',
            avatar_url: typeof p.avatar_url === 'string' ? p.avatar_url : null,
          });
        }
      }
    }

    const messages: ChatMessageItem[] = data
      .slice()
      .reverse()
      .map((r) => {
        const prof = profileMap.get(String(r.user_id));
        return {
          id: String(r.id),
          matchId: String(r.match_id),
          userId: String(r.user_id),
          userName: prof?.name ?? 'Cricket Fan',
          userRole: prof?.role ?? 'fan',
          avatarUrl: prof?.avatar_url ?? null,
          text: String(r.text),
          moderationStatus: 'approved',
          createdAt: String(r.created_at),
        };
      });

    return NextResponse.json(
      { messages, source: 'supabase' },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { messages: [], source: 'realtime_only' },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function POST(req: Request) {
  const { url, anonKey, serviceKey } = getSupabaseEnv();
  if (!url || !anonKey) {
    return NextResponse.json(
      { error: 'Live chat service is temporarily unavailable.', code: 'CHAT_UNCONFIGURED' },
      { status: 503 },
    );
  }

  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return NextResponse.json(
      { error: 'Please sign in to send chat messages.', code: 'UNAUTHORIZED' },
      { status: 401 },
    );
  }

  let bodyRaw: unknown;
  try {
    bodyRaw = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }
  const parsed = chatPostSchema.safeParse(bodyRaw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid chat message.' },
      { status: 400 },
    );
  }

  const authClient = createSupabaseClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser(token);
  if (userErr || !userData.user) {
    return NextResponse.json(
      { error: 'Session expired. Please sign in again.', code: 'UNAUTHORIZED' },
      { status: 401 },
    );
  }
  const user = userData.user;
  const userName =
    String(user.user_metadata?.name ?? '').trim() ||
    user.email?.split('@')[0] ||
    'Cricket Fan';

  // Distributed rate limit (Upstash Redis when configured, else per-instance memory fallback)
  const rl = await checkDistributedRateLimit(`chat:${user.id}`);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit exceeded. Max ${CHAT_RATE_LIMIT_MAX_MESSAGES} messages per 10 seconds.`,
        code: 'RATE_LIMITED',
      },
      { status: 429 },
    );
  }

  const cleanText = sanitizeChatText(parsed.data.text);
  if (!cleanText) {
    return NextResponse.json({ error: 'Message cannot be empty.' }, { status: 400 });
  }

  const hardBlock = deterministicModeration(cleanText);
  if (hardBlock) {
    return NextResponse.json(
      {
        error: `Message rejected by moderation: ${hardBlock.reason}`,
        code: 'MODERATION_REJECTED',
        category: hardBlock.category,
      },
      { status: 422 },
    );
  }

  const aiDecision = await runOptionalAiModeration(cleanText);
  if (aiDecision && !aiDecision.allowed) {
    return NextResponse.json(
      {
        error: `Message rejected by moderation: ${aiDecision.reason}`,
        code: 'MODERATION_REJECTED',
        category: aiDecision.category,
      },
      { status: 422 },
    );
  }

  const createdAt = new Date().toISOString();
  let persisted = false;
  let messageId = crypto.randomUUID();

  try {
    const dbClient = createSupabaseClient(url, serviceKey || anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(serviceKey ? {} : { global: { headers: { Authorization: `Bearer ${token}` } } }),
    });
    const { data: inserted, error: insertErr } = await dbClient
      .from('chat_messages')
      .insert({
        match_id: parsed.data.matchId,
        user_id: user.id,
        text: cleanText,
        moderation_status: 'approved',
      })
      .select('id, created_at')
      .single();

    if (!insertErr && inserted) {
      persisted = true;
      messageId = String(inserted.id);
    }
  } catch {
    persisted = false;
  }

  const message: ChatMessageItem = {
    id: messageId,
    matchId: parsed.data.matchId,
    userId: user.id,
    userName,
    userRole: 'fan',
    avatarUrl: null,
    text: cleanText,
    moderationStatus: 'approved',
    createdAt,
  };

  return NextResponse.json(
    { message, persisted, rateLimitBackend: rl.source },
    { status: 201 },
  );
}
