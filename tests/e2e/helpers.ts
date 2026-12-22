import { expect, type Page, type TestInfo } from '@playwright/test';

type Win = Window & { __xmas?: Record<string, unknown> & { ready?: boolean } };

export interface BootOptions {
  /** Extra query params, e.g. { tier: 'high' }. */
  query?: Record<string, string>;
  readyTimeoutMs?: number;
}

/** Collects page errors / console errors so tests can assert none happened. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  return errors;
}

/**
 * Open the app with the debug API and wait for `__xmas.ready`.
 * Returns false if the scene never became ready (e.g. no WebGL in headless WebKit).
 * TODO(M5): call __xmas.skipStart() and setAnimationSpeed(8) once the start screen exists.
 */
export async function boot(page: Page, opts: BootOptions = {}): Promise<boolean> {
  const params = new URLSearchParams({ debug: '1', reset: '1', ...opts.query });
  await page.goto(`/?${params.toString()}`);
  try {
    await expect
      .poll(() => page.evaluate(() => (window as Win).__xmas?.ready === true), {
        timeout: opts.readyTimeoutMs ?? 15_000,
      })
      .toBe(true);
    return true;
  } catch {
    return false;
  }
}

/** Skip the test on WebKit when WebGL is unavailable, logging the reason (plan 11). */
export async function skipIfNoWebGL(page: Page, testInfo: TestInfo, ready: boolean): Promise<void> {
  if (ready) return;
  const hasGL = await page.evaluate(() => {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  });
  const reason = `Scene not ready in 15 s on ${testInfo.project.name} (WebGL available: ${hasGL}).`;
  if (testInfo.project.name === 'mobile-webkit') {
    console.log(`[skip] ${reason}`);
    testInfo.skip(true, reason);
  }
  throw new Error(reason);
}

/** Single-finger drag. Real touch via CDP on Chromium; mouse pointer events elsewhere. */
export async function drag(
  page: Page,
  from: { x: number; y: number },
  dx: number,
  dy = 0,
  steps = 8,
) {
  const browser = page.context().browser()?.browserType().name();
  if (browser === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const pt = (x: number, y: number) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: pt(from.x, from.y),
    });
    for (let i = 1; i <= steps; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: pt(from.x + (dx * i) / steps, from.y + (dy * i) / steps),
      });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(from.x + (dx * i) / steps, from.y + (dy * i) / steps);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
  }
}
