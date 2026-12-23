import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { loadConfig } from '../src/config/env.js';
import { createDatabaseClient, type DatabaseClient } from '../src/db/client.js';
import { buildApplication, type BuiltApplication } from '../src/app.js';
import { parseRssMatches } from '../src/modules/matches/live-feed.service.js';
import {
  deterministicModeration,
  sanitizeChatText,
} from '../src/modules/moderation/moderation.service.js';
import { LlmService } from '../src/modules/ai/providers/llm-provider.js';
import { AskMatchService } from '../src/modules/ai/ask.service.js';
import { SimulatorService } from '../src/modules/simulator/simulator.service.js';
import { InningsSummaryService } from '../src/modules/ai/summary.service.js';
import { CommentaryService } from '../src/modules/ai/commentary.service.js';

describe('Hardening Suite: RSS XML, Moderation, AI Guards, Lease Mutex, Cycle Rollover, Cookies & Metrics', () => {
  describe('parseRssMatches (fast-xml-parser + Zod + URL allowlist)', () => {
    it('parses valid ESPNcricinfo live and upcoming fixtures cleanly', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0"><channel>
          <pubDate>Tue, 22 Dec 2026 16:00:00 +0000</pubDate>
          <item>
            <title>India 169/5 * v Sri Lanka 168/8</title>
            <link>http://www.espncricinfo.com/ci/engine/match/999001.html?CMP=OTC-RSS</link>
          </item>
          <item>
            <title>Australia Women v South Africa Women</title>
            <link>http://www.cricinfo.com/ci/engine/match/999002.html?CMP=OTC-RSS</link>
          </item>
        </channel></rss>`;
      const parsed = parseRssMatches(xml);
      expect(parsed.matches).toHaveLength(2);
      expect(parsed.matches[0]?.status).toBe('live');
      expect(parsed.matches[0]?.id).toBe('rss:999001');
      expect(parsed.matches[0]?.externalUrl).toMatch(/^https:\/\/www\.espncricinfo\.com\//);
      expect(parsed.matches[1]?.status).toBe('upcoming');
      expect(parsed.matches[1]?.id).toBe('rss:999002');
      expect(parsed.matches[1]?.externalUrl).toMatch(/^https:\/\/www\.cricinfo\.com\//);
      expect(parsed.matches[1]?.teamA.shortName).toBe('AUS-W');
      expect(parsed.pubDate).toBe('2026-12-22T16:00:00.000Z');
    });

    it('rejects XXE/DOCTYPE payloads and strips untrusted external URLs', () => {
      const xxe = `<!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]><rss><channel><item><title>&xxe; v India</title></item></channel></rss>`;
      expect(parseRssMatches(xxe).matches).toEqual([]);

      const evilLink = `<rss version="2.0"><channel>
        <item>
          <title>India 100/2 * v England 99/4</title>
          <link>javascript:alert(1)</link>
        </item>
        <item>
          <title>Bad Entry Without Separator</title>
          <link>https://evil.example.com/match/1.html</link>
        </item>
      </channel></rss>`;
      const res = parseRssMatches(evilLink);
      expect(res.matches).toHaveLength(1);
      expect(res.matches[0]?.externalUrl).toBeNull();
    });

    it('handles malformed XML gracefully without throwing', () => {
      expect(parseRssMatches('<rss><broken')).toEqual({ matches: [], pubDate: null });
    });
  });

  describe('ModerationService & XSS sanitization', () => {
    it('allows enthusiastic cricket banter and blocks threats, slurs, and spam', () => {
      expect(deterministicModeration('Bumrah destroyed the stumps! What a killer yorker!')).toBeNull();
      expect(deterministicModeration('Let us beat them in the death overs! FIRE!')).toBeNull();
      expect(deterministicModeration('I will kill you after the game')?.category).toBe('threat');
      expect(deterministicModeration('you asshole shut up')?.category).toBe('abuse');
      expect(deterministicModeration('aaaaaaaaaaaaaaaaaaa')?.category).toBe('spam');
      expect(deterministicModeration('guaranteed fixed match click here to win')?.category).toBe('spam');
    });

    it('escapes HTML angle brackets and strips control characters', () => {
      expect(sanitizeChatText('hello <script>alert(1)</script>\u0007')).toBe(
        'hello &lt;script&gt;alert(1)&lt;/script&gt;',
      );
    });
  });

  describe('LlmService 429 cooldown gating', () => {
    it('enters cooldown after HTTP 429 Retry-After and skips immediate retry', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response('rate limited', {
          status: 429,
          headers: { 'Retry-After': '10' },
        }),
      );
      try {
        const cfg = loadConfig({
          NODE_ENV: 'test',
          AI_PROVIDER: 'groq',
          GROQ_API_KEY: 'test-key-never-real',
          ALLOW_LOCAL_PGLITE: 'true',
          ALLOW_LOCAL_DEV_AUTH: 'true',
        });
        const llm = new LlmService(cfg);
        const first = await llm.generate({
          task: 'ask',
          systemPrompt: 'sys',
          userPrompt: 'usr',
        });
        expect(first).toBeNull();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(llm.getProviderHealth()[0]?.coolingDown).toBe(true);

        // Second call MUST short-circuit without calling fetch again
        const second = await llm.generate({
          task: 'ask',
          systemPrompt: 'sys',
          userPrompt: 'usr',
        });
        expect(second).toBeNull();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
      } finally {
        fetchSpy.mockRestore();
      }
    });
  });

  describe('DB-backed durability: cookies, metrics, lease mutex, commentary recovery, AI hallucination guard & cycle rollover', () => {
    let db: DatabaseClient;
    let built: BuiltApplication;
    let config: ReturnType<typeof loadConfig>;

    beforeAll(async () => {
      config = loadConfig({
        NODE_ENV: 'test',
        LOG_LEVEL: 'error',
        DATABASE_URL: '',
        ALLOW_LOCAL_PGLITE: 'true',
        LOCAL_PGLITE_DATA_DIR: '',
        ALLOW_LOCAL_DEV_AUTH: 'true',
        ADMIN_BOOTSTRAP_EMAILS: 'admin@hardening.test',
        AI_PROVIDER: 'none',
        SIMULATOR_AUTO_START: 'false',
        SIMULATOR_BALL_INTERVAL_MS: '5000',
        DEMO_MATCH_MAX_OVERS: '1',
        METRICS_TOKEN: 'secret-scrape-token',
      });
      db = await createDatabaseClient(config);
      // Use 1-over demo match so we can verify full Cycle 1 -> Cycle 2 rollover quickly!
      await db.query(`UPDATE public.matches SET max_overs = 1 WHERE id = 'demo'`);
      built = buildApplication(config, db);
    }, 30_000);

    afterAll(async () => {
      await built?.close();
      await db?.close();
    });

    it('supports HttpOnly cookies, cookie-based refresh, and clears cookies on logout', async () => {
      const signup = await request(built.app).post('/api/auth/signup').send({
        email: 'cookie@hardening.test',
        password: 'StrongPassword123!',
        name: 'Cookie Fan',
      });
      expect(signup.status).toBe(201);
      const setCookies = signup.headers['set-cookie'] as string[];
      expect(Array.isArray(setCookies)).toBe(true);
      expect(setCookies.some((c) => c.startsWith('krikbuzz_access=') && c.includes('HttpOnly'))).toBe(
        true,
      );

      const cookieHeader = setCookies.map((c) => c.split(';')[0]!).join('; ');
      const me = await request(built.app).get('/api/auth/me').set('Cookie', cookieHeader);
      expect(me.status).toBe(200);
      expect(me.body.user.email).toBe('cookie@hardening.test');

      const refreshed = await request(built.app)
        .post('/api/auth/refresh')
        .set('Cookie', cookieHeader)
        .send({});
      expect(refreshed.status).toBe(200);
      expect(refreshed.body.token).toBeTruthy();

      const logout = await request(built.app).post('/api/auth/logout').set('Cookie', cookieHeader);
      expect(logout.status).toBe(200);
      const cleared = logout.headers['set-cookie'] as string[];
      expect(cleared.some((c) => c.startsWith('krikbuzz_access=;'))).toBe(true);
    });

    it('protects Prometheus /metrics with METRICS_TOKEN and exposes expected gauges/counters', async () => {
      const deny = await request(built.app).get('/metrics');
      expect(deny.status).toBe(401);

      const ok = await request(built.app)
        .get('/metrics')
        .set('Authorization', 'Bearer secret-scrape-token');
      expect(ok.status).toBe(200);
      expect(ok.text).toContain('krikbuzz_http_requests_total');
      expect(ok.text).toContain('krikbuzz_ws_connections_active');
      expect(ok.text).toContain('krikbuzz_commentary_queue_depth');
    });

    it('rejects duplicate SimulatorService instance via distributed lease mutex', async () => {
      const secondSim = new SimulatorService(
        db,
        built.redis,
        config,
        built.matchesRepo,
        built.predictionsService,
        built.leaderboardService,
        built.commentaryService,
        new InningsSummaryService(db, built.redis, new LlmService(config)),
      );

      const r1 = await built.simulatorService.start('demo', 60_000);
      expect(r1.started).toBe(true);

      const r2 = await secondSim.start('demo', 60_000);
      expect(r2).toEqual({ started: false, status: 'lease_held_elsewhere' });

      await built.simulatorService.stop('demo');

      const r3 = await secondSim.start('demo', 60_000);
      expect(r3.started).toBe(true);
      await secondSim.stop('demo');
    });

    it('rolls demo match from Cycle 1 -> Cycle 2 with strictly monotonic seq and preserves Cycle 1 history', async () => {
      let sawCycle2 = false;
      const seenSeqs: number[] = [];

      for (let i = 0; i < 60 && !sawCycle2; i++) {
        const ball = await built.simulatorService.stepOnce('demo');
        if (ball) seenSeqs.push(ball.seq);
        const matchRow = await built.matchesRepo.getMatchRow('demo');
        if (Number(matchRow?.current_cycle) >= 2) {
          sawCycle2 = true;
        }
      }
      expect(sawCycle2).toBe(true);

      // Next delivery inside Cycle 2 MUST continue strictly above Cycle 1 max seq
      const c2Ball = await built.simulatorService.stepOnce('demo');
      expect(c2Ball).not.toBeNull();
      expect(c2Ball!.cycle).toBe(2);
      const maxC1Seq = seenSeqs[seenSeqs.length - 1]!;
      expect(c2Ball!.seq).toBe(maxC1Seq + 1);

      const history = await db.query<{ cycle: number; cnt: string }>(
        `SELECT cycle, COUNT(*)::text AS cnt FROM public.balls WHERE match_id = 'demo' GROUP BY cycle ORDER BY cycle`,
      );
      expect(history.rows.length).toBeGreaterThanOrEqual(2);
      expect(Number(history.rows[0]?.cnt)).toBeGreaterThan(0);
    });

    it('recovers missing and stale pending commentary rows idempotently', async () => {
      const ballRow = await db.query<{ id: string; seq: number }>(
        `SELECT id, seq FROM public.balls WHERE match_id = 'demo' ORDER BY seq ASC LIMIT 1`,
      );
      const firstBall = ballRow.rows[0]!;
      // Force row to stale 'pending'
      await db.query(
        `INSERT INTO public.ai_commentary (ball_id, match_id, cycle, seq, commentary, generation_status, created_at)
         VALUES ($1, 'demo', 1, $2, '', 'pending', NOW() - INTERVAL '1 minute')
         ON CONFLICT (ball_id) DO UPDATE SET generation_status = 'pending', commentary = '', created_at = NOW() - INTERVAL '1 minute'`,
        [firstBall.id, firstBall.seq],
      );

      const comm = new CommentaryService(db, built.redis, new LlmService(config));
      const recovered = await comm.recoverPendingJobs(50);
      expect(recovered).toBeGreaterThanOrEqual(1);

      const after = await db.query<{ commentary: string; generation_status: string }>(
        `SELECT commentary, generation_status FROM public.ai_commentary WHERE ball_id = $1`,
        [firstBall.id],
      );
      expect(after.rows[0]?.generation_status).not.toBe('pending');
      expect((after.rows[0]?.commentary ?? '').length).toBeGreaterThan(5);
    });

    it('blocks hallucinated LLM numbers in AskMatchService and falls back to exact DB facts', async () => {
      const fakeHallucinatingLlm = {
        hasLiveProvider: () => true,
        generate: async () => ({
          text: 'The top scorer smashed 999 runs off 777 balls!',
          provider: 'groq' as const,
        }),
      } as unknown as LlmService;

      const ask = new AskMatchService(built.matchesRepo, fakeHallucinatingLlm);
      const res = await ask.ask('demo', 'Who is the top scorer?');
      expect(res.grounded).toBe(true);
      expect(res.provider).toBe('grounded-db');
      expect(res.answer).not.toContain('999');
    });

    it('rejects cookie-only mutating requests from untrusted Origins under CSRF guard', async () => {
      const { createCsrfOriginCheck } = await import('../src/middleware/auth.js');
      const prodLike = { ...config, isProd: true, corsOrigins: ['https://krikbuzz.live'] };
      const middleware = createCsrfOriginCheck(prodLike);

      const errCaught = await new Promise<unknown>((resolve) => {
        const fakeReq = {
          method: 'POST',
          path: '/matches/demo/chat',
          header: (name: string) => {
            const k = name.toLowerCase();
            if (k === 'cookie') return 'krikbuzz_access=abc123';
            if (k === 'origin') return 'https://evil-attacker.example';
            return undefined;
          },
        };
        middleware(fakeReq as never, {} as never, (err?: unknown) => resolve(err ?? null));
      });
      expect(errCaught).toMatchObject({ statusCode: 403, code: 'CSRF_ORIGIN_REJECTED' });
    });
  });
});
