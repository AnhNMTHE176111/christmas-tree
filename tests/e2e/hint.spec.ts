import { expect, test } from '@playwright/test';
import { boot, drag, skipIfNoWebGL, trackErrors, waitReady, xmas } from './helpers';

test('first-visit drag hint shows once, a drag dismisses it, and it never returns', async ({
  page,
}, testInfo) => {
  const errors = trackErrors(page);
  // Skip the start screen but keep normal speed so the hint stays up long enough to interact with.
  const ready = await boot(page, { skipStart: false });
  await skipIfNoWebGL(page, testInfo, ready);
  await xmas(page, (d) => d.skipStart());

  const hint = page.getByTestId('drag-hint');
  await expect(hint).toHaveText('Kéo để xoay cây');
  // Shown after HINT_DELAY_S of GSAP time. With software GL under load, frames can take > 0.5 s and
  // GSAP's lag smoothing then advances only ~33 ms per frame, so allow far more real time.
  await expect(hint).toHaveClass(/is-visible/, { timeout: 20_000 });
  expect((await xmas(page, (d) => d.state())).seenHint).toBe(false);

  const box = (await page.locator('#scene').boundingBox())!;
  await drag(page, { x: box.width * 0.3, y: box.height * 0.5 }, 120);
  await expect(hint).not.toHaveClass(/is-visible/);
  await expect.poll(() => xmas(page, (d) => d.state().seenHint)).toBe(true);

  await page.reload();
  expect(await waitReady(page)).toBe(true);
  await expect(page.getByTestId('drag-hint')).toHaveCount(0);
  expect(errors, errors.join('\n')).toEqual([]);
});
