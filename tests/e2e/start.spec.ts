import { expect, test, type Page } from '@playwright/test';
import { content } from '../../src/content';
import { boot, skipIfNoWebGL, tapAt, trackErrors } from './helpers';

/**
 * Start screen (plan 10 / plan 11 §start.spec).
 * TODO(M5 integration): remove the `test.skip(true, …)` below once main.ts gates boot behind
 * createStartScreen() and __xmas exposes `started()` (see "Ghi chú implement" in plan 10).
 */
test.skip(true, 'wired in integration');

type StartDebug = { ready?: boolean; started?: () => boolean; camera: () => { distance: number } };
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
  await expect(start.locator('.start-title')).toContainText('Giáng sinh của');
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

  await tapStartButton(page);
  await expect(start).toBeHidden();
  await expect(page.locator('#scene')).toBeVisible();
  await expect.poll(() => dbg(page, (d) => d.started?.())).toBe(true);
  expect(await dbg(page, (d) => d.ready)).toBe(true);
  // Intro fly-in ends near the default distance (it starts at 12).
  await expect
    .poll(() => dbg(page, (d) => d.camera().distance), { timeout: 10_000 })
    .toBeLessThan(11);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('an early tap shows "Đang chuẩn bị…" and enters by itself when loading ends', async ({
  page,
}, testInfo) => {
  // Slow the card images down so the user can tap before loading finishes.
  await page.route('**/images/cards/**', async (route) => {
    await new Promise((r) => setTimeout(r, 2500));
    await route.continue();
  });
  await page.goto('/?debug=1&reset=1');
  const button = page.getByTestId('start-button');
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await page.waitForFunction(() => !!(window as { __xmas?: unknown }).__xmas);
  await tapStartButton(page);
  await expect(button).toContainText('Đang chuẩn bị…');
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
});
