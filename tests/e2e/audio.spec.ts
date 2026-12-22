import { expect, test } from '@playwright/test';
import { boot, skipIfNoWebGL, trackErrors, waitReady, xmas } from './helpers';

/**
 * Music button (plan 08 / plan 11 §audio.spec): toggles aria-pressed and state().muted, and the
 * muted choice survives a reload. Real sound is not asserted (headless), only the wrapper's state.
 */
test('music button toggles mute and persists across reload', async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  const ready = await boot(page);
  await skipIfNoWebGL(page, testInfo, ready);

  const button = page.getByTestId('music-button');
  await expect(button).toBeVisible();
  // aria-pressed="true" = music on (default after ?reset=1).
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  expect((await xmas(page, (d) => d.state())).muted).toBe(false);
  // skipStart never unlocks audio (headless stays silent).
  expect((await xmas(page, (d) => d.audio())).unlocked).toBe(false);

  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => xmas(page, (d) => d.state().muted)).toBe(true);
  expect((await xmas(page, (d) => d.audio())).muted).toBe(true);

  await page.reload();
  expect(await waitReady(page)).toBe(true);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  expect((await xmas(page, (d) => d.state())).muted).toBe(true);
  expect((await xmas(page, (d) => d.audio())).muted).toBe(true);

  // Turning music back on is a user gesture: it also unlocks the audio.
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => xmas(page, (d) => d.state().muted)).toBe(false);
  await expect.poll(() => xmas(page, (d) => d.audio().unlocked)).toBe(true);
  expect(errors, errors.join('\n')).toEqual([]);
});
