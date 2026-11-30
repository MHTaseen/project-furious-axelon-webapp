import { expect, test } from '@playwright/test';

test.describe('Furious Axelon E2E verification', () => {
  test('renders private login screen, toggles EN/BN and dark mode with zero console errors or overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Furious Axelon' })).toBeVisible();
    await expect(page.getByLabel('Username or Email')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();

    // No public sign-up option anywhere
    await expect(page.getByText(/sign up|register/i)).toHaveCount(0);

    // Switch to Bangla
    await page.getByRole('button', { name: 'Switch language' }).click();
    await expect(page.getByRole('heading', { name: 'ফিউরিয়াস অ্যাক্সেলন' })).toBeVisible();

    // Switch back to English
    await page.getByRole('button', { name: 'ভাষা পরিবর্তন করুন' }).click();
    await expect(page.getByRole('heading', { name: 'Furious Axelon' })).toBeVisible();

    // Toggle Dark mode
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // Verify no horizontal overflow (360px mobile & desktop)
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    expect(consoleErrors).toEqual([]);
  });

  test('gates all protected app routes behind login when unauthenticated', async ({ page }) => {
    for (const path of [
      '/sell',
      '/products',
      '/purchases',
      '/customers',
      '/money',
      '/reports',
      '/repairs',
      '/settings/staff',
      '/settings/security',
    ]) {
      await page.goto(path);
      await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    }
  });

  test('renders public catalog route cleanly without requiring login', async ({ page }) => {
    await page.goto('/catalog/nonexistent-shop-check');
    await expect(page.getByRole('heading', { name: 'Catalog Not Available' })).toBeVisible();

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);
  });
});
