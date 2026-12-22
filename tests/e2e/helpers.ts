import { expect, type Page, type TestInfo } from '@playwright/test';

type Win = Window & { __xmas?: Record<string, unknown> & { ready?: boolean } };

export interface BootOptions {
  /** Extra query params, e.g. { tier: 'high' }. */
  query?: Record<string, string>;
  readyTimeoutMs?: number;
  /** Call __xmas.skipStart() + setAnimationSpeed(8) after ready (default true, plan 11). */
  skipStart?: boolean;
  /** Start from a clean state (?reset=1). Default true. */
  reset?: boolean;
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
 * Then (unless skipStart: false) skips the start screen and speeds GSAP up 8× (plan 11).
 */
export async function boot(page: Page, opts: BootOptions = {}): Promise<boolean> {
  const params = new URLSearchParams({ debug: '1', ...opts.query });
  if (opts.reset !== false) params.set('reset', '1');
  await page.goto(`/?${params.toString()}`);
  return waitReady(page, opts);
}

/**
 * Default wait for `__xmas.ready`. CI runners render WebGL in software on shared cores and a cold
 * boot (shader compiles, landmark ring, textures) has taken > 15 s there, so CI waits longer.
 */
export const READY_TIMEOUT_MS = process.env.CI ? 60_000 : 15_000;

/** Wait for __xmas.ready (e.g. after page.reload()) and apply the standard test setup. */
export async function waitReady(page: Page, opts: BootOptions = {}): Promise<boolean> {
  try {
    await expect
      .poll(() => page.evaluate(() => (window as Win).__xmas?.ready === true), {
        timeout: opts.readyTimeoutMs ?? READY_TIMEOUT_MS,
      })
      .toBe(true);
  } catch {
    return false;
  }
  if (opts.skipStart !== false) {
    await page.evaluate(async () => {
      const d = (window as unknown as { __xmas: XmasTestApi }).__xmas;
      await d.skipStart();
      d.setAnimationSpeed(8);
    });
  }
  return true;
}

/** The subset of window.__xmas the e2e tests use. */
export interface XmasTestApi {
  ready: boolean;
  skipStart(): Promise<void>;
  /** Past the start screen (tap or skipStart). */
  started(): boolean;
  audio(): {
    unlocked: boolean;
    muted: boolean;
    playing: boolean;
    bgmLoaded: boolean;
    bgmFailed: boolean;
    ducked: boolean;
    lastSfx: string | null;
    sfxCount: number;
  };
  setAnimationSpeed(mult: number): void;
  screenPositionOf(name: string): { x: number; y: number; visible: boolean };
  faceObject(name: string): Promise<void>;
  rotateTo(yaw: number): void;
  camera(): { yaw: number; pitch: number; distance: number };
  gestureMode(): string;
  state(): {
    seed: number;
    viewedCards: number[];
    topUnlocked: boolean;
    giftMap: Record<string, string>;
    openedBoxes: string[];
    muted: boolean;
    seenHint: boolean;
  };
  reset(): void;
  openCard(id: number): Promise<void>;
  closeOverlay(): Promise<void>;
  overlayOpen(): boolean;
  starUnlocked(): boolean;
  /** 1 = hanging card shown, 0 = faded out while its overlay is open. */
  cardVisibility(id: number): number;
  gpuMemory(): { geometries: number; textures: number; programs: number };
  perf(): { fps: number; drawCalls: number; triangles: number; tier: string };
  three: { renderer: { forceContextLoss(): void; forceContextRestore(): void } };
  // ---- Gifts (M4)
  setGiftMap(map: Record<string, string>): void;
  beginTear(boxId: string): Promise<void>;
  showGift(boxId: string): Promise<void>;
  swipe(dir: SwipeDir): void;
  /** Feed a swipe straight into the tear flow (no gesture classification). */
  tearSwipe(dir: SwipeDir): Promise<void>;
  giftState(): { phase: string; boxId: string | null; step: number };
  revealOpen(): boolean;
  giftsIdle(): Promise<void>;
  flags: { reducedMotion: boolean };
}

export type SwipeDir = 'up' | 'down' | 'left' | 'right';

/** Run a function against window.__xmas in the page. */
export function xmas<T>(
  page: Page,
  fn: (d: XmasTestApi, arg: unknown) => T | Promise<T>,
  arg?: unknown,
) {
  return page.evaluate(
    ([src, a]) => {
      const f = new Function(`return (${src})`)() as (d: unknown, a: unknown) => unknown;
      return f((window as unknown as { __xmas: unknown }).__xmas, a);
    },
    [fn.toString(), arg] as const,
  ) as Promise<Awaited<T>>;
}

/** Real tap: touchscreen (iPhone contexts have touch); mouse click if touch is unavailable. */
export async function tapAt(page: Page, x: number, y: number) {
  try {
    await page.touchscreen.tap(x, y);
  } catch {
    await page.mouse.click(x, y);
  }
}

/**
 * Rotate the tree so the named object faces the camera, then tap its real screen position
 * (plan 11 `tapObject`). Returns the tapped position.
 */
export async function tapObject(page: Page, name: string) {
  await xmas(page, (d, n) => d.faceObject(n as string), name);
  const pos = await xmas(page, (d, n) => d.screenPositionOf(n as string), name);
  expect(pos.visible, `${name} should be visible and pickable at its screen position`).toBe(true);
  await tapAt(page, pos.x, pos.y);
  return pos;
}

/** Skip the test on WebKit when WebGL is unavailable, logging the reason (plan 11). */
export async function skipIfNoWebGL(page: Page, testInfo: TestInfo, ready: boolean): Promise<void> {
  if (ready) return;
  const hasGL = await page.evaluate(() => {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  });
  const reason = `Scene not ready in ${READY_TIMEOUT_MS / 1000} s on ${testInfo.project.name} (WebGL available: ${hasGL}).`;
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

/**
 * Two real taps 120 ms apart (plan 11 `doubleTapAt`). On Chromium the touches go through CDP with
 * explicit timestamps: with software GL each input event is delivered a frame (hundreds of ms)
 * late, which would otherwise stretch the pair beyond the 320 ms double-tap window.
 */
export async function doubleTapAt(page: Page, x: number, y: number) {
  const browser = page.context().browser()?.browserType().name();
  if (browser !== 'chromium') {
    await tapAt(page, x, y);
    await page.waitForTimeout(120);
    await tapAt(page, x, y);
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  const pt = [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  const t0 = Date.now() / 1000;
  for (const [type, t] of [
    ['touchStart', 0],
    ['touchEnd', 0.05],
    ['touchStart', 0.12],
    ['touchEnd', 0.17],
  ] as const) {
    await cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : pt,
      timestamp: t0 + t,
    });
  }
  await cdp.detach();
}

/** Rotate the tree so `name` faces the camera, then double-tap its real screen position. */
export async function doubleTapObject(page: Page, name: string) {
  await xmas(page, (d, n) => d.faceObject(n as string), name);
  const pos = await xmas(page, (d, n) => d.screenPositionOf(n as string), name);
  expect(pos.visible, `${name} should be visible and pickable at its screen position`).toBe(true);
  await doubleTapAt(page, pos.x, pos.y);
  return pos;
}

const SWIPE_VEC: Record<SwipeDir, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

/**
 * Swipe (plan 11): real touch via CDP `Input.dispatchTouchEvent` on Chromium (6 intermediate points,
 * 140 px). Software GL renders at a few fps, so each CDP event takes hundreds of ms to be delivered;
 * explicit event timestamps 33 ms apart keep the gesture a ~200 ms swipe as the page sees it.
 * On WebKit (no CDP) the swipe is injected with `__xmas.swipe(dir)`.
 */
export async function swipe(page: Page, dir: SwipeDir, from?: { x: number; y: number }) {
  const browser = page.context().browser()?.browserType().name();
  if (browser !== 'chromium') {
    await xmas(page, (d, a) => d.swipe(a as SwipeDir), dir);
    return;
  }
  const vp = page.viewportSize()!;
  const start = from ?? { x: vp.width / 2, y: vp.height * 0.45 };
  const [vx, vy] = SWIPE_VEC[dir];
  const dist = 140;
  const steps = 6;
  const t0 = Date.now() / 1000;
  const cdp = await page.context().newCDPSession(page);
  const pt = (x: number, y: number) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: pt(start.x, start.y),
    timestamp: t0,
  });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: pt(start.x + (vx * dist * i) / steps, start.y + (vy * dist * i) / steps),
      timestamp: t0 + 0.033 * i,
    });
  }
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
    timestamp: t0 + 0.033 * (steps + 1),
  });
  await cdp.detach();
}
