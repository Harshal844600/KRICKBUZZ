import { describe, expect, it, beforeEach } from 'vitest';
import {
  sanitizeChatText,
  deterministicModeration,
  checkInMemoryRateLimit,
  resetInMemoryRateLimitsForTests,
} from '../lib/chat-safety';
import {
  cleanTeamLabel,
  normalizeTeamKey,
  findBestCricScoreMatch,
  type CricScoreEntry,
} from '../lib/cricscore-resolver';

describe('Cloud Chat Safety & Rate Limiter', () => {
  beforeEach(() => {
    resetInMemoryRateLimitsForTests();
  });

  it('neutralizes HTML/XSS angle brackets and strips ASCII control chars', () => {
    expect(sanitizeChatText('<script>alert(1)</script> Hello\u0007!')).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt; Hello!',
    );
  });

  it('allows harmless cricket banter', () => {
    expect(deterministicModeration('What a fantastic shot! Bumrah killed the stumps!')).toBeNull();
    expect(deterministicModeration('Attack the bowler now! India Jeetega!')).toBeNull();
  });

  it('blocks threats, hate/abuse, and spam deterministically', () => {
    expect(deterministicModeration('i will kill you after the match')?.category).toBe('threat');
    expect(deterministicModeration('shut the fuck up asshole')?.category).toBe('abuse');
    expect(deterministicModeration('buy crypto free bitcoin now')?.category).toBe('spam');
  });

  it('enforces sliding-window rate limit (5 allowed, 6th blocked, resets after window)', () => {
    const base = 1_700_000_000_000;
    for (let i = 0; i < 5; i += 1) {
      expect(checkInMemoryRateLimit('u1', 5, 10_000, base + i * 500).allowed).toBe(true);
    }
    const blocked = checkInMemoryRateLimit('u1', 5, 10_000, base + 3_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);

    // After 10s window elapses, sending is allowed again
    expect(checkInMemoryRateLimit('u1', 5, 10_000, base + 12_000).allowed).toBe(true);
  });
});

describe('cricScore Match Resolver', () => {
  const sampleEntries: CricScoreEntry[] = [
    {
      id: 'odi-1',
      t1: 'Bangladesh Women [BANW]',
      t2: 'New Zealand Women [NZW]',
      t1s: '224/7 (50)',
      t2s: '227/2 (42)',
      ms: 'result',
      dateTimeGMT: '2026-12-17T00:00:00',
    },
    {
      id: 'odi-2',
      t1: 'Bangladesh Women [BANW]',
      t2: 'New Zealand Women [NZW]',
      t1s: '194/9 (46)',
      t2s: '197/3 (35)',
      ms: 'result',
      dateTimeGMT: '2026-12-20T00:00:00',
    },
    {
      id: 'odi-3',
      t1: 'Bangladesh Women [BANW]',
      t2: 'New Zealand Women [NZW]',
      t1s: '162/10 (49.4)',
      t2s: '163/5 (30.3)',
      ms: 'result',
      dateTimeGMT: '2026-12-23T00:00:00',
    },
  ];

  it('cleans bracketed short codes and normalizes team keys', () => {
    expect(cleanTeamLabel('New Zealand Women [NZW]')).toEqual({
      name: 'New Zealand Women',
      short: 'NZW',
    });
    expect(normalizeTeamKey('New Zealand Women [NZW]')).toBe('new zealand women');
  });

  it('disambiguates multi-match series by exact runs/wickets regardless of team order', () => {
    const matched = findBestCricScoreMatch(sampleEntries, {
      teamA: 'New Zealand Women',
      teamB: 'Bangladesh Women',
      summaryScore: 'NZ-W 163/5* · BAN-W 162/10',
    });
    expect(matched?.id).toBe('odi-3');
  });

  it('returns null when no matching teams exist', () => {
    expect(
      findBestCricScoreMatch(sampleEntries, {
        teamA: 'Ireland',
        teamB: 'Scotland',
      }),
    ).toBeNull();
  });
});
