import { existsSync, mkdirSync } from 'node:fs';
import { expect, type Page, test, type TestInfo } from '@playwright/test';
import {
  boot,
  doubleTapObject,
  drag,
  skipIfNoWebGL,
  tapAt,
  tapObject,
  trackErrors,
  xmas,
  type XmasTestApi,
} from './helpers';

/**
 * Background ring (plan 16 §5.9): LED sign + 5 landmarks around the tree.
 * Screenshots go to test-results/landmarks/ for visual review.
 */

const IDS = [
  'led-sign',
  'thang-long-capital',
  'fpt-university',
  'dai-hoc-cong-doan',
  'tay-ho-riverview',
  'homestay',
] as const;
type Id = (typeof IDS)[number];

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface Entry {
  id: Id;
  slot: number;
  faceYaw: number;
  behindness: number;
  rise: number;
  visible: boolean;
  triangles: number;
  drawnTriangles: number;
  placeholder: boolean;
  problems: string[];
  signature: readonly string[];
}
interface Letter {
  line: number;
  index: number;
  char: string;
  dots: number;
  group: number;
  bbox: [number, number, number, number];
}
interface LandmarksApi {
  list(): Entry[];
  faceLandmark(id: Id, opts?: { offsetDeg?: number; duration?: number }): Promise<void>;
  screenRect(id: Id): Rect | null;
  rectOf(name: string): Rect | null;
  isolate(id: Id | null, opts?: { daylight?: boolean }): void;
  sign(): { text: string; dotCount: number; fontOk: boolean; letters: Letter[] } | null;
  signLineRect(line: 1 | 2): Rect | null;
  signLevels(): number[];
  setSignTime(t: number | null): void;
}
type Api = XmasTestApi & {
  landmarks: LandmarksApi;
  rotateTo(yaw: number): void;
  pickAt(x: number, y: number): { type: string } | null;
  zoomBy(f: number): void;
  three: { scene: { getObjectByName(n: string): { visible: boolean } | undefined } };
};

const lm = <T>(page: Page, fn: (l: LandmarksApi, arg: unknown) => T | Promise<T>, arg?: unknown) =>
  page.evaluate(
    ([src, a]) => {
      const f = new Function(`return (${src})`)() as (l: unknown, a: unknown) => unknown;
      return f((window as unknown as { __xmas: { landmarks: unknown } }).__xmas.landmarks, a);
    },
    [fn.toString(), arg] as const,
  ) as Promise<Awaited<T>>;

/** Two animation frames: the ring applies show/hide in the app tick. */
const frames = (page: Page) =>
  page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );

const SHOTS = 'test-results/landmarks';
mkdirSync(SHOTS, { recursive: true });

async function start(page: Page, testInfo: TestInfo, query = {}) {
  const ready = await boot(page, { query: { tier: 'high', ...query } });
  await skipIfNoWebGL(page, testInfo, ready);
  // The ring is built during loading, before `ready`.
  await expect.poll(() => lm(page, (l) => l.sign() !== null)).toBe(true);
}

const argmaxBehind = (list: Entry[]) =>
  list.reduce((best, e) => (e.behindness > best.behindness ? e : best)).id;

test.describe('landmark ring (plan 16)', () => {
  test('ring order, builder contract, first view behind the tree', async ({ page }, testInfo) => {
    const errors = trackErrors(page);
    await start(page, testInfo);
    const list = await lm(page, (l) => l.list());
    expect(list.map((e) => e.id)).toEqual(IDS);
    for (const e of list.slice(1)) {
      expect(e.problems, `${e.id}: ${e.problems.join('; ')}`).toEqual([]);
      // A builder that exists must be used; a missing one falls back to a placeholder.
      expect(e.placeholder, e.id).toBe(!existsSync(`src/scene/landmarks/${e.id}.ts`));
      expect(e.triangles).toBeGreaterThan(0);
    }

    // First view: the LED sign right behind the tree, centred, its arch over the star.
    const first = list[0]!;
    expect(first.behindness).toBeGreaterThan(0.99);
    expect(first.visible).toBe(true);
    const vp = page.viewportSize()!;
    const rect = (await lm(page, (l) => l.screenRect('led-sign')))!;
    expect(rect).not.toBeNull();
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x + rect.width).toBeLessThanOrEqual(vp.width);
    expect(Math.abs(rect.x + rect.width / 2 - vp.width / 2)).toBeLessThan(25);
    const star = (await lm(page, (l) => l.rectOf('star-mesh')))!;
    const name = (await lm(page, (l) => l.signLineRect(2)))!;
    // Plan 16 §5.5: the name sits to the right of the star, level with it (not down the tree),
    // never on the star or under the music button (top-right).
    expect(name.x).toBeGreaterThan(star.x + star.width);
    expect(name.y).toBeGreaterThanOrEqual(0);
    expect(name.y).toBeLessThan(star.y + star.height);
    const music = (await page.getByTestId('music-button').boundingBox())!;
    const line1 = (await lm(page, (l) => l.signLineRect(1)))!;
    const overlaps = (a: Rect, b: { x: number; y: number; width: number; height: number }) =>
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    expect(overlaps(name, music)).toBe(false);
    expect(overlaps(line1, music)).toBe(false);
    await page.screenshot({ path: `${SHOTS}/landmark-ring-start.png` });
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('sign reads "Merry Christmas Nguyệt" with both diacritics of ệ', async ({
    page,
  }, testInfo) => {
    await start(page, testInfo);
    const sign = (await lm(page, (l) => l.sign()))!;
    expect(sign.text).toBe('Merry Christmas Nguyệt');
    expect(sign.fontOk).toBe(true);
    expect(sign.dotCount).toBeLessThanOrEqual(4096);
    expect(sign.letters.map((l) => l.char).join('')).toBe('MerryChristmasNguyệt');
    expect(sign.letters).toHaveLength(20);
    for (const l of sign.letters)
      expect(l.dots, `${l.char} (line ${l.line})`).toBeGreaterThanOrEqual(8);
    const u = sign.letters.find((l) => l.line === 2 && l.char === 'u')!;
    const e = sign.letters.find((l) => l.line === 2 && l.char === 'ệ')!;
    expect(e.bbox[3]).toBeGreaterThan(u.bbox[3] + 0.05); // circumflex above
    expect(e.bbox[1]).toBeLessThan(u.bbox[1] - 0.03); // dot below
    // The flickering letters are the r of Merry, the t of Christmas and the y of Nguyệt.
    const flicker = sign.letters.filter((l) => l.group >= 1 && l.group <= 3);
    expect(flicker.map((l) => `${l.line}:${l.index}:${l.char}`)).toEqual([
      '1:2:r',
      '1:11:t',
      '2:3:y',
    ]);
  });

  test('dragging left → right meets the landmarks in the owner order', async ({
    page,
  }, testInfo) => {
    test.setTimeout(420_000);
    await start(page, testInfo);
    // faceLandmark also stops the auto-rotate.
    await lm(page, (l) => l.faceLandmark('led-sign', { duration: 0 }));
    const vp = page.viewportSize()!;
    const settle = async () => {
      let prev = NaN;
      for (let i = 0; i < 40; i++) {
        const yaw = await xmas(page, (d) => d.camera().yaw);
        if (Math.abs(yaw - prev) < 2e-3) return yaw;
        prev = yaw;
        await page.waitForTimeout(150);
      }
      return prev;
    };
    for (const dir of [1, -1]) {
      const y0 = await settle();
      const seen: Id[] = [argmaxBehind(await lm(page, (l) => l.list()))];
      let yaw = y0;
      for (let i = 0; i < 60 && Math.abs(yaw - y0) < Math.PI * 2 + 0.3; i++) {
        const from = { x: dir > 0 ? vp.width * 0.3 : vp.width * 0.7, y: vp.height * 0.72 };
        await drag(page, from, dir * 80, 0, 4);
        const next = await settle();
        // Never skip a slot: one step must stay under 60°.
        expect(Math.abs(next - yaw)).toBeLessThan(1.0);
        yaw = next;
        await frames(page);
        const id = argmaxBehind(await lm(page, (l) => l.list()));
        if (seen[seen.length - 1] !== id) seen.push(id);
      }
      const expected =
        dir > 0 ? [...IDS, 'led-sign'] : ['led-sign', ...[...IDS].slice(1).reverse(), 'led-sign'];
      expect(seen, `drag ${dir > 0 ? 'left → right' : 'right → left'}`).toEqual(expected);
    }
  });

  test('every landmark faces the camera; shots at 0° and ±18°', async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    await start(page, testInfo);
    const vp = page.viewportSize()!;
    for (const id of IDS) {
      for (const offsetDeg of [0, -18, 18]) {
        await lm(
          page,
          (l, a) => l.faceLandmark(...(a as [Id, { offsetDeg: number; duration: number }])),
          [id, { offsetDeg, duration: 0 }],
        );
        const entry = (await lm(page, (l) => l.list())).find((e) => e.id === id)!;
        expect(entry.rise, id).toBe(1);
        expect(entry.visible, id).toBe(true);
        const r = (await lm(page, (l, a) => l.screenRect(a as Id), id))!;
        expect(r, id).not.toBeNull();
        expect(r.x < vp.width && r.x + r.width > 0 && r.y < vp.height && r.y + r.height > 0).toBe(
          true,
        );
        const tag = offsetDeg === 0 ? '0' : offsetDeg < 0 ? 'm18' : 'p18';
        await page.screenshot({ path: `${SHOTS}/${id}-${tag}.png` });
      }
    }
  });

  test('never more than 3 shown, the near half always hidden, within budget', async ({
    page,
  }, testInfo) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await start(page, testInfo);
    await lm(page, (l) => l.faceLandmark('led-sign', { duration: 0 }));
    const base = await xmas(page, (d) => d.camera().yaw);
    let maxCalls = 0;
    let maxExtraTriangles = 0;
    for (let i = 0; i < 72; i++) {
      const yaw = base + (i / 72) * Math.PI * 2;
      await xmas(page, (d, y) => (d as Api).rotateTo(y as number), yaw);
      await frames(page);
      const list = await lm(page, (l) => l.list());
      const shown = list.filter((e) => e.visible);
      expect(shown.length, `yaw step ${i}`).toBeLessThanOrEqual(3);
      for (const e of list) {
        if (e.behindness < 0) expect(e.visible, `${e.id} in front of the tree`).toBe(false);
        if (e.behindness < -0.5) expect(e.rise).toBe(0);
      }
      if (i % 6 === 0) {
        const withRing = await xmas(page, (d) => d.perf());
        maxCalls = Math.max(maxCalls, withRing.drawCalls);
        await xmas(page, (d) => {
          (d as Api).three.scene.getObjectByName('landmarks')!.visible = false;
        });
        await frames(page);
        const without = await xmas(page, (d) => d.perf());
        await xmas(page, (d) => {
          (d as Api).three.scene.getObjectByName('landmarks')!.visible = true;
        });
        await frames(page);
        maxExtraTriangles = Math.max(maxExtraTriangles, withRing.triangles - without.triangles);
      }
    }
    console.log(`[landmarks] max draw calls ${maxCalls}, max extra triangles ${maxExtraTriangles}`);
    expect(maxCalls).toBeLessThanOrEqual(47);
    expect(maxExtraTriangles).toBeLessThanOrEqual(5500);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('low tier stays within 34 draw calls', async ({ page }, testInfo) => {
    await start(page, testInfo, { tier: 'low' });
    let maxCalls = 0;
    for (const id of IDS) {
      await lm(page, (l, a) => l.faceLandmark(a as Id, { duration: 0 }), id);
      await frames(page);
      maxCalls = Math.max(maxCalls, (await xmas(page, (d) => d.perf())).drawCalls);
    }
    expect(maxCalls).toBeLessThanOrEqual(34);
    await page.screenshot({ path: `${SHOTS}/landmark-ring-low.png` });
  });

  test('landmarks never get in the way of cards, gifts, drag and pinch', async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    await start(page, testInfo);
    // Tap a card: a landmark is behind the tree whatever the yaw (slots are 60° apart).
    await tapObject(page, 'card:2');
    await expect(page.getByTestId('card-overlay')).toBeVisible();
    expect((await lm(page, (l) => l.list())).some((e) => e.rise === 1)).toBe(true);
    await xmas(page, (d) => d.closeOverlay());
    await expect.poll(() => xmas(page, (d) => d.overlayOpen())).toBe(false);

    // Tap where only the LED sign is (the heart, left of the star): nothing happens.
    await lm(page, (l) => l.faceLandmark('led-sign', { duration: 0 }));
    const line1 = (await lm(page, (l) => l.signLineRect(1)))!;
    const spot = { x: line1.x + line1.width * 0.12, y: line1.y + line1.height * 0.5 };
    expect(await xmas(page, (d, p) => (d as Api).pickAt((p as Rect).x, (p as Rect).y), spot)).toBe(
      null,
    );
    const mode = await xmas(page, (d) => d.gestureMode());
    await tapAt(page, spot.x, spot.y);
    await page.waitForTimeout(500);
    expect(await xmas(page, (d) => d.gestureMode())).toBe(mode);
    expect(await xmas(page, (d) => d.overlayOpen())).toBe(false);

    // Drag rotates, pinch zooms, with the sign behind the tree.
    const vp = page.viewportSize()!;
    const yaw0 = await xmas(page, (d) => d.camera().yaw);
    await drag(page, { x: spot.x, y: spot.y }, 120);
    await expect.poll(() => xmas(page, (d) => d.camera().yaw)).toBeGreaterThan(yaw0 + 0.3);
    const dist0 = await xmas(page, (d) => d.camera().distance);
    await pinch(page, { x: vp.width / 2, y: vp.height * 0.4 }, 60, 150);
    await expect.poll(() => xmas(page, (d) => d.camera().distance)).toBeLessThan(dist0 - 0.2);

    // Back to the default zoom, then double-tap a gift box: the tear flow starts.
    const dist1 = await xmas(page, (d) => d.camera().distance);
    await xmas(page, (d, f) => (d as Api).zoomBy(f as number), dist1 / dist0);
    await doubleTapObject(page, 'box:box1');
    await expect.poll(() => xmas(page, (d) => d.giftState().phase)).toBe('tearing');
  });

  test('flicker: irregular, a few letters only, never off', async ({ page }, testInfo) => {
    await start(page, testInfo);
    const samples = await lm(page, (l) => {
      const out: number[][] = [];
      for (let i = 0; i < 600; i++) {
        l.setSignTime(i * 0.05);
        out.push(l.signLevels());
      }
      l.setSignTime(null);
      return out;
    });
    expect(samples).toHaveLength(600);
    for (const s of samples) {
      expect(s[0]).toBe(1);
      for (const v of s) expect(v).toBeGreaterThanOrEqual(0.14);
    }
    for (const g of [1, 2, 3]) {
      const values = samples.map((s) => s[g]!);
      expect(
        values.filter((v) => v >= 0.999).length / values.length,
        `group ${g}`,
      ).toBeGreaterThanOrEqual(0.8);
      expect(
        values.some((v) => v < 1),
        `group ${g}`,
      ).toBe(true);
    }
  });

  test('reduced motion: steady sign, landmarks pop instead of rising', async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await start(page, testInfo);
    const levels = await lm(page, (l) => {
      const out: number[][] = [];
      for (let i = 0; i < 200; i++) {
        l.setSignTime(i * 0.13);
        out.push(l.signLevels());
      }
      return out;
    });
    for (const s of levels) expect(s).toEqual([1, 1, 1, 1, 1]);
    await lm(page, (l) => l.faceLandmark('led-sign', { duration: 0 }));
    const base = await xmas(page, (d) => d.camera().yaw);
    for (let i = 0; i < 48; i++) {
      await xmas(page, (d, y) => (d as Api).rotateTo(y as number), base + (i / 48) * Math.PI * 2);
      await frames(page);
      for (const e of await lm(page, (l) => l.list())) expect([0, 1]).toContain(e.rise);
    }
  });

  for (const vp of [
    { width: 430, height: 932 },
    { width: 375, height: 667 },
    { width: 1280, height: 800 },
  ]) {
    test(`sign fits ${vp.width}×${vp.height}`, async ({ page }, testInfo) => {
      const errors = trackErrors(page);
      await page.setViewportSize(vp);
      await start(page, testInfo);
      await lm(page, (l) => l.faceLandmark('led-sign', { duration: 0 }));
      const rect = (await lm(page, (l) => l.screenRect('led-sign')))!;
      const name = (await lm(page, (l) => l.signLineRect(2)))!;
      if (vp.width < 1000) {
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(vp.width);
      }
      // The name is never cut, on phones and on desktop.
      expect(name.x).toBeGreaterThanOrEqual(0);
      expect(name.x + name.width).toBeLessThanOrEqual(vp.width);
      expect(name.y).toBeGreaterThanOrEqual(0);
      await page.screenshot({ path: `${SHOTS}/landmark-ring-${vp.width}x${vp.height}.png` });
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }
});

/** Two-finger pinch via CDP touch: fingers move apart from `gap` to `gap + spread` px. */
async function pinch(page: Page, c: { x: number; y: number }, gap: number, spread: number) {
  if (page.context().browser()?.browserType().name() !== 'chromium') {
    // No CDP touch on WebKit: inject the zoom the pinch would make (like helpers.swipe does).
    await xmas(page, (d, f) => (d as Api).zoomBy(f as number), (gap + spread) / gap);
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  const pts = (d: number) => [
    { x: c.x - d / 2, y: c.y, id: 1, radiusX: 4, radiusY: 4, force: 1 },
    { x: c.x + d / 2, y: c.y, id: 2, radiusX: 4, radiusY: 4, force: 1 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(gap) });
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: pts(gap + (spread * i) / 6),
    });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}
