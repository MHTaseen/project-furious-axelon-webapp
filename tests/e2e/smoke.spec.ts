import { expect, test } from '@playwright/test';

const RESPONSIVE_WIDTHS = [320, 360, 390, 412, 768, 1280] as const;

async function assertNoHorizontalOverflowOrClippedButtons(page: import('@playwright/test').Page) {
  const result = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const sw = document.documentElement.scrollWidth;
    const clippedButtons: string[] = [];

    for (const el of document.querySelectorAll('button, a')) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      // Ignore screen-reader-only skip links
      if (el.className.includes('sr-only')) continue;
      if (rect.right > vw + 2 || rect.left < -2) {
        clippedButtons.push(
          `${(el.textContent ?? '').trim().slice(0, 30)} [left=${Math.round(rect.left)}, right=${Math.round(rect.right)}, vw=${vw}]`,
        );
      }
    }

    return { vw, sw, clippedButtons };
  });

  expect(
    result.sw,
    `Horizontal overflow detected: scrollWidth=${result.sw} > clientWidth=${result.vw}`,
  ).toBeLessThanOrEqual(result.vw);
  expect(result.clippedButtons, 'Buttons/links overflow viewport').toEqual([]);
}

test.describe('Furious Axelon E2E & responsive verification', () => {
  test('renders private login screen, toggles EN/BN and dark mode with zero console errors', async ({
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
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();

    // No public sign-up option anywhere
    await expect(page.getByText(/sign up|register/i)).toHaveCount(0);

    // Switch to Bangla
    await page.getByRole('button', { name: 'Switch language' }).click();
    await expect(page.getByRole('heading', { name: 'ফিউরিয়াস অ্যাক্সেলন' })).toBeVisible();
    await assertNoHorizontalOverflowOrClippedButtons(page);

    // Switch back to English
    await page.getByRole('button', { name: 'ভাষা পরিবর্তন করুন' }).click();
    await expect(page.getByRole('heading', { name: 'Furious Axelon' })).toBeVisible();

    // Toggle Dark mode
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await assertNoHorizontalOverflowOrClippedButtons(page);
    expect(consoleErrors).toEqual([]);
  });

  test('has zero horizontal scrolling or clipped buttons across 320px-1280px in English and Bangla', async ({
    page,
  }) => {
    for (const width of RESPONSIVE_WIDTHS) {
      await page.setViewportSize({ width, height: 800 });

      // Check login page in English & Bangla
      await page.goto('/');
      await expect(page.getByRole('button', { name: /Sign in|সাইন ইন/ })).toBeVisible();
      await assertNoHorizontalOverflowOrClippedButtons(page);

      const langBtn = page.getByRole('button', { name: /Switch language|ভাষা পরিবর্তন করুন/ });
      await langBtn.click();
      await assertNoHorizontalOverflowOrClippedButtons(page);
      await langBtn.click();

      // Check public catalog route at every width
      await page.goto('/catalog/nonexistent-shop-check');
      await expect(
        page.getByRole('heading', { name: /Catalog Not Available|ক্যাটালগ উপলব্ধ নয়/ }),
      ).toBeVisible();
      await assertNoHorizontalOverflowOrClippedButtons(page);
    }
  });

  test('gates all protected app routes behind login when unauthenticated and has zero overflow at 360px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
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
      await assertNoHorizontalOverflowOrClippedButtons(page);
    }

    // Check Forgot Password flow & /reset-password fallback at 360px
    await page.goto('/');
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await expect(page.getByRole('button', { name: 'Send Reset Link' })).toBeVisible();
    await assertNoHorizontalOverflowOrClippedButtons(page);

    await page.goto('/reset-password');
    await expect(page.getByRole('button', { name: 'Back to Sign in' })).toBeVisible();
    await assertNoHorizontalOverflowOrClippedButtons(page);
  });
});
