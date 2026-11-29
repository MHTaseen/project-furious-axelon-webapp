import { expect, test } from '@playwright/test';

test.describe('Stage 0 smoke tests', () => {
  test('renders home, toggles language EN/BN and light/dark mode with zero console errors', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Welcome to Furious Axelon' })).toBeVisible();
    await expect(page.getByText('৳1,25,000.00')).toBeVisible();

    // Switch to Bangla
    await page.getByRole('button', { name: 'Switch language' }).click();
    await expect(page.getByRole('heading', { name: 'ফিউরিয়াস অ্যাক্সেলনে স্বাগতম' })).toBeVisible();

    // Switch back to English
    await page.getByRole('button', { name: 'ভাষা পরিবর্তন করুন' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome to Furious Axelon' })).toBeVisible();

    // Toggle Dark mode
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // Verify no horizontal overflow (especially on 360px mobile)
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    expect(consoleErrors).toEqual([]);
  });
});
