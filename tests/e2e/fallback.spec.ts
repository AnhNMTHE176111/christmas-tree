import { expect, test } from '@playwright/test';
import { content } from '../../src/content';

/**
 * WebGL fallback (plan 10 / plan 11 §fallback.spec): Chromium with WebGL disabled must show the
 * polite message and all 10 wishes as text.
 * TODO(M5 integration): remove the `test.skip(true, …)` below once main.ts uses
 * hasWebGL()/showFallback() from src/ui/fallback.ts.
 */
test.skip(true, 'wired in integration');

test.use({
  launchOptions: { args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'] },
});

test('no WebGL → fallback with all 10 wishes', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebGL can only be switched off by flag in Chromium');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/?debug=1&reset=1');
  const fallback = page.getByTestId('fallback');
  await expect(fallback).toBeVisible();
  await expect(fallback).toContainText('không mở được cây thông 3D');
  await expect(page.getByTestId('start-screen')).toBeHidden();

  const wishes = fallback.getByTestId('fallback-wish');
  await expect(wishes).toHaveCount(10);
  for (const card of content.cards) {
    const wish = wishes.nth(card.id - 1);
    await expect(wish).toContainText(card.message.replace(/\s+/g, ' ').trim().slice(0, 40));
    if (card.title) await expect(wish).toContainText(card.title);
  }
  // The list is readable on a phone: it scrolls to the last wish.
  await wishes.nth(9).scrollIntoViewIfNeeded();
  await expect(wishes.nth(9)).toBeInViewport();
  expect(errors, errors.join('\n')).toEqual([]);
});
