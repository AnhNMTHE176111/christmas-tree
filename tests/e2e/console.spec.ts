import { expect, test, type Page } from '@playwright/test';
import { content } from '../../src/content';
import { boot, skipIfNoWebGL, swipe, trackErrors, xmas } from './helpers';

/**
 * Whole happy path without console errors (plan 11 §console.spec): the real start screen (tap →
 * audio unlock + intro), all 10 cards and all 5 gifts through the debug helpers, with real SFX
 * playing. Any `pageerror` or `console.error` fails the test.
 */
const MAP = {
  box1: 'jumpscare',
  box2: 'bts-tickets',
  box3: 'toy',
  box4: 'jungkook',
  box5: 'chicken-feet',
} as const;

async function tapStart(page: Page) {
  const button = page.getByTestId('start-button');
  await expect(button).toHaveAttribute('aria-disabled', 'false', { timeout: 15_000 });
  const box = (await button.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByTestId('start-screen')).toBeHidden();
  await expect.poll(() => xmas(page, (d) => d.started()), { timeout: 15_000 }).toBe(true);
}

test('happy path: start, 10 cards, 5 gifts, no console errors', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  const ready = await boot(page, { skipStart: false });
  await skipIfNoWebGL(page, testInfo, ready);

  await tapStart(page);
  await xmas(page, (d) => d.setAnimationSpeed(8));
  expect((await xmas(page, (d) => d.audio())).unlocked).toBe(true);

  // ---- Cards 1..9, then the star unlocks and card 10 opens.
  for (let id = 1; id <= 9; id++) {
    await xmas(page, (d, i) => d.openCard(i as number), id);
    await expect(page.getByTestId('card-title')).toHaveText(content.cards[id - 1]!.title ?? '');
  }
  await xmas(page, (d) => d.closeOverlay());
  await expect.poll(() => xmas(page, (d) => d.state().topUnlocked)).toBe(true);
  await xmas(page, (d) => d.openCard(10));
  await expect(page.getByTestId('card-love')).toBeVisible();
  await xmas(page, (d) => d.closeOverlay());
  await expect(page.getByTestId('card-overlay')).toBeHidden();
  expect((await xmas(page, (d) => d.state())).viewedCards).toHaveLength(10);

  // ---- All 5 gifts.
  await xmas(page, (d, m) => d.setGiftMap(m as Record<string, string>), MAP);
  for (const box of content.boxes) {
    await xmas(page, (d, b) => d.beginTear(b as string), box.id);
    for (const dir of box.tearSequence) await swipe(page, dir);
    await expect(page.getByTestId('reveal-panel')).toBeVisible({ timeout: 15_000 });
    await xmas(page, (d) => d.closeOverlay());
    await expect(page.getByTestId('reveal-panel')).toBeHidden();
    await expect.poll(() => xmas(page, (d) => d.giftState().phase)).toBe('idle');
  }
  expect((await xmas(page, (d) => d.state())).openedBoxes).toHaveLength(5);

  // SFX actually went through the audio wrapper (synth fallback, no files).
  const audio = await xmas(page, (d) => d.audio());
  expect(audio.sfxCount).toBeGreaterThan(10);
  expect(errors, errors.join('\n')).toEqual([]);
});
