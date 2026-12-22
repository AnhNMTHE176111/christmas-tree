import { expect, test } from '@playwright/test';
import { content } from '../../src/content';

/**
 * WebGL fallback (plan 10 / plan 11 §fallback.spec): Chromium with WebGL disabled must show the
 * polite message and all 7 wishes as text.
 */

// The Chromium-only launch flags below crash WebKit's launcher (seen on Linux CI), so skip the whole
// file before any browser starts.
test.skip(
  ({ browserName }) => browserName !== 'chromium',
  'WebGL can only be switched off by flag in Chromium',
);

test.use({
  launchOptions: { args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'] },
});

test('no WebGL → fallback with all 7 wishes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/?debug=1&reset=1');
  const fallback = page.getByTestId('fallback');
  await expect(fallback).toBeVisible();
  await expect(fallback).toContainText('không mở được cây thông 3D');
  await expect(fallback).toContainText(`Giáng sinh của ${content.recipientName}`);
  await expect(page.getByTestId('start-screen')).toBeHidden();

  const wishes = fallback.getByTestId('fallback-wish');
  await expect(wishes).toHaveCount(content.cards.length);
  for (const card of content.cards) {
    const wish = wishes.nth(card.id - 1);
    await expect(wish).toContainText(card.message.replace(/\s+/g, ' ').trim().slice(0, 40));
    if (card.title) await expect(wish).toContainText(card.title);
  }
  // The list is readable on a phone: it scrolls to the last wish.
  await wishes.nth(content.cards.length - 1).scrollIntoViewIfNeeded();
  await expect(wishes.nth(content.cards.length - 1)).toBeInViewport();
  expect(errors, errors.join('\n')).toEqual([]);
});
