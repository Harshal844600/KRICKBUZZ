import { test, expect } from '@playwright/test';

test.describe('KRIKBUZZ LIVE end-to-end flows', () => {
  test('renders Cyber Yellow hero landing page and navigates to live arena', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /CRICKET\./i })).toBeVisible();
    await page.getByRole('link', { name: /ENTER LIVE ARENA/i }).first().click();
    await expect(page).toHaveURL(/\/live/);
    await expect(page.getByLabel('Live match scoreboard')).toBeVisible();
  });

  test('navigates match discovery, predictions, leaderboard, and ask AI', async ({ page }) => {
    await page.goto('/matches');
    await expect(page.getByText('Mumbai Mavericks vs Bengaluru Blaze')).toBeVisible();

    await page.goto('/ask');
    await expect(page.getByRole('heading', { name: /ASK THE MATCH/i })).toBeVisible();
    await page.getByRole('button', { name: 'What is the current run rate?' }).click();
    await expect(page.getByText(/run rate|enough match data/i)).toBeVisible();

    await page.goto('/leaderboard');
    await expect(page.getByRole('heading', { name: /LEADERBOARD/i })).toBeVisible();
  });

  test('supports signup, prediction call, and safe chat banter', async ({ page }) => {
    const email = `e2e-${Date.now()}@krikbuzz.test`;
    await page.goto('/auth/signup');
    await page.getByLabel('Display Name').fill('Playwright Fan');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('StrongPass123!');
    await page.getByRole('button', { name: /Create Fan Account/i }).click();

    await expect(page).toHaveURL(/\/live/);
    await expect(page.getByLabel('Over prediction panel')).toBeVisible();
    await page.getByRole('radio', { name: /6–10/i }).click();
    await page.getByRole('button', { name: /Lock Prediction/i }).click();
    await expect(page.getByText(/Prediction Submitted/i)).toBeVisible();

    const chatInput = page.getByLabel('Chat message');
    if (await chatInput.isVisible()) {
      await chatInput.fill('What a fantastic shot!');
      await page.getByLabel('Send message').click();
      await expect(page.getByText('What a fantastic shot!')).toBeVisible();
    }
  });
});
