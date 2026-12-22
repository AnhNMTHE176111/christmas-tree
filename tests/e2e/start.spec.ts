import { expect, test, type Page } from '@playwright/test';
import { content } from '../../src/content';
import { boot, skipIfNoWebGL, tapAt, trackErrors } from './helpers';

/** Start screen (plan 10 / plan 11 §start.spec). */

type StartDebug = {
  ready?: boolean;
  started?: () => boolean;
  camera: () => { distance: number; pitch: number };
  audio: () => { unlocked: boolean; playing: boolean; bgmLoaded: boolean };
};
const dbg = <T>(page: Page, fn: (d: StartDebug) => T) =>
  page.evaluate((src) => {
    const f = new Function(`return (${src})`)() as (d: unknown) => unknown;
    return f((window as unknown as { __xmas: unknown }).__xmas);
  }, fn.toString()) as Promise<Awaited<T>>;

async function tapStartButton(page: Page) {
  const box = (await page.getByTestId('start-button').boundingBox())!;
  await tapAt(page, box.x + box.width / 2, box.y + box.height / 2);
}

test('start screen paints from static HTML before any JS runs', async ({ page }) => {
  await page.route('**/*.js', (route) => route.abort());
  await page.route('**/*.ts', (route) => route.abort());
  await page.goto('/?debug=1&reset=1');
  const start = page.getByTestId('start-screen');
  await expect(start).toBeVisible();
  // The static markup already carries the recipient's name (no JS needed).
  await expect(start.locator('.start-title')).toHaveText(`Giáng sinh của ${content.recipientName}`);
  await expect(page.getByTestId('start-button')).toHaveAttribute('aria-disabled', 'true');
  const bg = await start.evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(bg).toContain('gradient'); // never a white screen
});

test('loads to 100 %, enables the button, tap enters the scene', async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  const ready = await boot(page, { skipStart: false });
  await skipIfNoWebGL(page, testInfo, ready);

  const start = page.getByTestId('start-screen');
  await expect(start).toBeVisible();
  await expect(start.locator('.start-title')).toHaveText(`Giáng sinh của ${content.recipientName}`);
  await expect(page.getByTestId('music-credit')).toHaveText(content.music.credit);
  const button = page.getByTestId('start-button');
  await expect(button).toHaveAttribute('aria-disabled', 'false', { timeout: 15_000 });
  await expect(page.getByTestId('start-percent')).toContainText('100%');
  await expect(button).toHaveText('Chạm để mở 🎄');
  expect(await dbg(page, (d) => d.started?.())).toBe(false);
  // Behind the start screen the camera waits at the intro pose (far + high); audio is still locked.
  const introPose = await dbg(page, (d) => d.camera());
  expect(introPose.pitch).toBeGreaterThan(0.3);
  expect(await dbg(page, (d) => d.audio().unlocked)).toBe(false);
  expect(await dbg(page, (d) => d.audio().bgmLoaded)).toBe(true);

  await tapStartButton(page);
  await expect(start).toBeHidden();
  await expect(page.locator('#scene')).toBeVisible();
  await expect.poll(() => dbg(page, (d) => d.started?.())).toBe(true);
  expect(await dbg(page, (d) => d.ready)).toBe(true);
  // The tap is the user gesture that unlocks audio.
  await expect.poll(() => dbg(page, (d) => d.audio().unlocked)).toBe(true);
  // Intro fly-in ends at the default pose: closer and lower than the intro pose.
  await expect
    .poll(() => dbg(page, (d) => d.camera().distance), { timeout: 10_000 })
    .toBeLessThan(introPose.distance / 1.3);
  await expect.poll(() => dbg(page, (d) => d.camera().pitch)).toBeLessThan(0.15);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('an early tap shows "Đang chuẩn bị…" and enters by itself when loading ends', async ({
  page,
}, testInfo) => {
  // Hold the card images until the test has seen the "preparing" state, so the user can tap before
  // loading finishes (software GL can block the main thread for seconds while the scene builds).
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/images/cards/**', async (route) => {
    await gate;
    await route.continue();
  });
  // Don't wait for `load`: the held images would block it.
  await page.goto('/?debug=1&reset=1', { waitUntil: 'commit' });
  const button = page.getByTestId('start-button');
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  // The credit line is filled by start-screen.ts: from then on the tap handler is live.
  await expect(page.getByTestId('music-credit')).not.toBeEmpty();
  await tapStartButton(page);
  await expect(button).toContainText('Đang chuẩn bị…');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  release();
  // No second tap needed.
  await expect(page.getByTestId('start-screen')).toBeHidden({ timeout: 20_000 });
  const ready = await page
    .waitForFunction(() => (window as { __xmas?: { ready?: boolean } }).__xmas?.ready === true)
    .then(() => true)
    .catch(() => false);
  await skipIfNoWebGL(page, testInfo, ready);
});

test('debug skipStart hides the start screen instantly and keeps audio off', async ({
  page,
}, testInfo) => {
  const ready = await boot(page); // boot() calls __xmas.skipStart()
  await skipIfNoWebGL(page, testInfo, ready);
  await expect(page.getByTestId('start-screen')).toBeHidden();
  expect(await dbg(page, (d) => d.started?.())).toBe(true);
  expect(await dbg(page, (d) => d.audio().unlocked)).toBe(false);
});
