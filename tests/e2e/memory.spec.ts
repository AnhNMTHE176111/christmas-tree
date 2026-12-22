import { expect, test, type Page } from '@playwright/test';
import { boot, skipIfNoWebGL, trackErrors, xmas } from './helpers';

/**
 * Leak check (QA perf pass): opening / closing cards and gift reveals again and again must give back
 * every GPU resource (geometries, textures, shader programs) and DOM node it created. One warm-up
 * cycle and one full camera turn first (lazily created resources such as a box's articulated parts,
 * and geometries uploaded on first sight, are allowed once).
 */
const MAP = {
  box1: 'jumpscare',
  box2: 'bts-tickets',
  box3: 'toy',
  box4: 'jungkook',
  box5: 'chicken-feet',
} as const;

async function tear(page: Page, box: string) {
  await xmas(page, (d, b) => d.beginTear(b as string), box);
  for (let k = 0; k < 3; k++) {
    const dir = await page.getByTestId('tear-hint').getAttribute('data-dir');
    await xmas(page, (d, a) => d.tearSwipe(a as 'up'), dir);
    if (k < 2) await expect.poll(() => xmas(page, (d) => d.giftState().step)).toBeGreaterThan(k);
  }
  await expect.poll(() => xmas(page, (d) => d.revealOpen()), { timeout: 20_000 }).toBe(true);
  await xmas(page, (d) => d.closeOverlay());
}

async function cycle(page: Page) {
  for (const id of [1, 2, 3]) await xmas(page, (d, i) => d.openCard(i as number), id);
  await xmas(page, (d) => d.closeOverlay());
  for (const box of ['box1', 'box3', 'box4']) {
    await xmas(page, (d, b) => d.showGift(b as string), box);
    await expect.poll(() => xmas(page, (d) => d.revealOpen())).toBe(true);
    await xmas(page, (d) => d.closeOverlay());
  }
  await expect.poll(() => xmas(page, (d) => d.giftState().phase)).toBe('idle');
}

/**
 * three.js uploads a geometry the first time its object is drawn, i.e. once it is inside the
 * frustum. Turn the camera all the way round once so the baseline doesn't depend on the yaw the
 * auto-rotation happened to be at.
 */
const sweepYaw = (page: Page) =>
  page.evaluate(async () => {
    const d = (window as unknown as { __xmas: { rotateTo(yaw: number): void } }).__xmas;
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    for (let k = 0; k < 12; k++) {
      d.rotateTo((k / 12) * Math.PI * 2);
      await frame();
    }
  });

const snapshot = (page: Page) =>
  page.evaluate(() => {
    const d = (window as unknown as { __xmas: { gpuMemory(): object } }).__xmas;
    return { ...d.gpuMemory(), dom: document.getElementsByTagName('*').length };
  });

test('cards + gift reveals open/close N times: GPU resources and DOM return to baseline', async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  const ready = await boot(page);
  await skipIfNoWebGL(page, testInfo, ready);
  await xmas(page, (d) => (d.flags.reducedMotion = true)); // short jumpscare
  await xmas(page, (d, m) => d.setGiftMap(m as Record<string, string>), MAP);
  for (const box of ['box1', 'box3', 'box4']) await tear(page, box);
  await cycle(page);
  await sweepYaw(page);
  const base = await snapshot(page);

  for (let i = 0; i < 3; i++) await cycle(page);
  // Toasts / confetti DOM settle with real timers; poll instead of sleeping.
  await expect.poll(() => snapshot(page), { timeout: 10_000 }).toEqual(base);
  expect(errors, errors.join('\n')).toEqual([]);
});
