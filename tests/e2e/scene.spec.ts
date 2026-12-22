import { expect, test } from '@playwright/test';
import { boot, drag, skipIfNoWebGL, trackErrors } from './helpers';

type Debug = {
  ready: boolean;
  version: string;
  perf(): { fps: number; drawCalls: number; triangles: number; tier: string };
  camera(): { yaw: number; pitch: number; distance: number };
  screenPositionOf(name: string): { x: number; y: number; visible: boolean };
  rotateTo(yaw: number): void;
  faceObject(name: string): Promise<void>;
};

test.describe('scene smoke', () => {
  test('boots, renders and rotates on drag', async ({ page }, testInfo) => {
    const errors = trackErrors(page);
    const ready = await boot(page, { query: { tier: 'high' } });
    await skipIfNoWebGL(page, testInfo, ready);

    const canvas = page.locator('#scene');
    await expect(canvas).toBeVisible();

    const info = await page.evaluate(() => {
      const d = (window as unknown as { __xmas: Debug }).__xmas;
      return { version: d.version, perf: d.perf() };
    });
    expect(info.version).toMatch(/^\d+\.\d+\.\d+/);
    // Let a few frames render so stats are populated.
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { __xmas: Debug }).__xmas.perf().drawCalls),
      )
      .toBeGreaterThan(0);
    const perf = await page.evaluate(() => (window as unknown as { __xmas: Debug }).__xmas.perf());
    console.log(`[perf] ${testInfo.project.name}: ${JSON.stringify(perf)}`);
    expect(perf.drawCalls).toBeLessThanOrEqual(60);

    // Star is pickable and on screen.
    const star = await page.evaluate(() =>
      (window as unknown as { __xmas: Debug }).__xmas.screenPositionOf('star'),
    );
    expect(star.visible).toBe(true);

    // Screenshot for visual review (not a pixel baseline yet).
    await page.screenshot({
      path: `test-results/scene${testInfo.project.name === 'mobile-chromium' ? '' : '-' + testInfo.project.name}.png`,
    });

    // Drag horizontally → yaw changes by roughly dx * 0.0062.
    await page.evaluate(() => (window as unknown as { __xmas: Debug }).__xmas.rotateTo(0));
    const before = await page.evaluate(
      () => (window as unknown as { __xmas: Debug }).__xmas.camera().yaw,
    );
    const box = (await canvas.boundingBox())!;
    await drag(page, { x: box.width * 0.25, y: box.height * 0.6 }, 200);
    const after = await page.evaluate(
      () => (window as unknown as { __xmas: Debug }).__xmas.camera().yaw,
    );
    expect(after - before).toBeGreaterThan(0.8); // 200 px * 0.0062 ≈ 1.24 rad (+ inertia)

    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test('debug API is not exposed in production without ?debug=1', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#scene')).toBeVisible();
  // Give boot a moment to run (it is synchronous after module load).
  await page.waitForFunction(() => document.readyState === 'complete');
  expect(await page.evaluate(() => 'xmas' in window || '__xmas' in window)).toBe(false);
});
