import { test, expect } from '@playwright/test';

test.describe('KRIKBUZZ LIVE end-to-end flows', () => {
  test('renders hero landing page and /live without blank screen or errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /CRICKET\./i })).toBeVisible();
    await page.getByRole('link', { name: /ENTER LIVE ARENA/i }).first().click();
    await expect(page).toHaveURL(/\/live/);
    await expect(
      page
        .getByLabel('Live match scoreboard')
        .or(page.getByLabel('Real-time match scoreboard'))
        .or(page.getByText(/Loading live cricket scores/i)),
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('has zero horizontal overflow on key mobile and desktop routes', async ({ page }) => {
    for (const route of ['/', '/live', '/matches', '/chat', '/play', '/auth/login', '/auth/signup']) {
      await page.goto(route);
      await page.waitForLoadState('domcontentloaded');
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(overflow.scrollWidth, `Horizontal overflow detected on ${route}`).toBeLessThanOrEqual(
        overflow.clientWidth + 1,
      );
    }
  });

  test('serves live cricket scores via /api/live-scores and opens Match Centre', async ({ request, page }) => {
    const res = await request.get('/api/live-scores');
    expect(res.ok()).toBeTruthy();
    const json = (await res.json()) as { matches?: Array<{ id: string }> };
    expect(Array.isArray(json.matches)).toBe(true);

    await page.goto('/matches');
    await expect(page.getByRole('heading', { name: /LIVE/i }).first()).toBeVisible();

    if (json.matches && json.matches.length > 0) {
      const targetId = encodeURIComponent(json.matches[0]!.id);
      await page.goto(`/matches/${targetId}`);
      await expect(page.getByLabel('Real-time match scoreboard')).toBeVisible();
    }
  });

  test('navigates ask AI, leaderboard, predictions, and arcade pages', async ({ page }) => {
    await page.goto('/ask');
    await expect(page.getByRole('heading', { name: /ASK THE MATCH/i })).toBeVisible();

    await page.goto('/leaderboard');
    await expect(page.getByRole('heading', { name: /LEADERBOARD/i })).toBeVisible();

    await page.goto('/predictions');
    await expect(page.getByRole('heading', { name: /CALL THE NEXT OVER/i })).toBeVisible();

    await page.goto('/play');
    await expect(page.getByRole('heading', { name: /SUPER OVER/i }).first()).toBeVisible();
  });
});
