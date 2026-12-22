import { expect, test, type Page } from '@playwright/test';
import { content } from '../../src/content';
import {
  boot,
  doubleTapObject,
  skipIfNoWebGL,
  swipe,
  tapObject,
  trackErrors,
  waitReady,
  xmas,
  type SwipeDir,
} from './helpers';

/** Fixed assignment for deterministic tests (plan 11). */
const FIXED_MAP = {
  box1: 'jumpscare',
  box2: 'bts-tickets',
  box3: 'toy',
  box4: 'jungkook',
  box5: 'frog-hotpot',
} as const;
type BoxId = keyof typeof FIXED_MAP;

const LABEL: Record<SwipeDir, string> = {
  up: 'Vuốt lên',
  down: 'Vuốt xuống',
  left: 'Vuốt sang trái',
  right: 'Vuốt sang phải',
};
const seqOf = (id: string) => content.boxes.find((b) => b.id === id)!.tearSequence;
const giftOf = (kind: string) => content.gifts.find((g) => g.kind === kind)!;

async function setMap(page: Page) {
  await xmas(page, (d, m) => d.setGiftMap(m as Record<string, string>), FIXED_MAP);
  expect((await xmas(page, (d) => d.state())).giftMap).toEqual(FIXED_MAP);
}

/** Do the 3 guided swipes of `id`, checking the hint advances after each one. */
async function tearOpen(page: Page, id: BoxId) {
  const hint = page.getByTestId('tear-hint');
  const seq = seqOf(id);
  for (let k = 0; k < 3; k++) {
    await expect(hint).toHaveAttribute('data-step', String(k));
    await expect(hint).toContainText(LABEL[seq[k]!]);
    await swipe(page, seq[k]!);
  }
  // The legendary (Jungkook) intro runs before the panel shows; at a few software-GL fps GSAP's
  // lag smoothing stretches it past the default 10 s.
  await expect(page.getByTestId('reveal-panel')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('reveal-title')).toHaveText(giftOf(FIXED_MAP[id]).title);
  await expect(hint).toBeHidden();
}

/** Alpha of the Jungkook cut-out at its top-left corner and in the middle of the body. */
function imageAlpha(page: Page) {
  return page.getByTestId('reveal-image').evaluate((img: HTMLImageElement) => {
    if (!img.complete || !img.naturalWidth) return null;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    const at = (fx: number, fy: number) =>
      g.getImageData(Math.floor(c.width * fx), Math.floor(c.height * fy), 1, 1).data[3];
    return { corner: at(0.01, 0.01), body: at(0.5, 0.55) };
  });
}

async function closeReveal(page: Page) {
  await page.getByTestId('reveal-close').click();
  await expect(page.getByTestId('reveal-panel')).toBeHidden();
  await expect.poll(() => xmas(page, (d) => d.giftState().phase)).toBe('idle');
  await expect.poll(() => xmas(page, (d) => d.gestureMode())).toBe('orbit');
}

test.describe('gifts', () => {
  let errors: string[] = [];
  test.beforeEach(async ({ page }, testInfo) => {
    errors = trackErrors(page);
    const ready = await boot(page);
    await skipIfNoWebGL(page, testInfo, ready);
    await setMap(page);
  });
  test.afterEach(() => {
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('real double-tap + swipes open box2; wrong swipe; reload never tears again', async ({
    page,
  }) => {
    await doubleTapObject(page, 'box:box2');
    const hint = page.getByTestId('tear-hint');
    await expect(hint).toBeVisible();
    await expect(hint).toContainText(LABEL[seqOf('box2')[0]]); // "Vuốt sang trái"
    await expect.poll(() => xmas(page, (d) => d.gestureMode())).toBe('tear');
    await expect(page.getByTestId('tear-cancel')).toBeVisible();

    // Wrong direction: box shakes, toast, still step 1 of 3.
    await swipe(page, 'down');
    await expect(page.getByTestId('toast')).toContainText('Thử vuốt theo mũi tên nhé');
    await expect(hint).toHaveAttribute('data-step', '0');
    await expect(hint).toContainText(LABEL.left);
    expect((await xmas(page, (d) => d.giftState())).step).toBe(0);
    expect((await xmas(page, (d) => d.state())).openedBoxes).toEqual([]);

    await tearOpen(page, 'box2');
    // Persisted the moment the lid opened.
    expect((await xmas(page, (d) => d.state())).openedBoxes).toEqual(['box2']);
    await expect(page.getByTestId('ticket')).toHaveCount(2);

    await closeReveal(page);
    await expect(page.getByTestId('toast')).toContainText('Còn 4 hộp quà nữa');
    expect((await xmas(page, (d) => d.state())).openedBoxes).toContain('box2');

    await page.reload();
    expect(await waitReady(page)).toBe(true);
    const after = await xmas(page, (d) => d.state());
    expect(after.openedBoxes).toEqual(['box2']);
    expect(after.giftMap).toEqual(FIXED_MAP);

    // Double-tap on the opened box: shows the gift, never the tear hint.
    await doubleTapObject(page, 'box:box2');
    await expect(page.getByTestId('reveal-panel')).toBeVisible();
    await expect(page.getByTestId('reveal-title')).toHaveText(giftOf('bts-tickets').title);
    await expect(hint).toBeHidden();
    expect((await xmas(page, (d) => d.giftState())).phase).toBe('revealed');
    await closeReveal(page);

    // Single tap shows it again.
    await tapObject(page, 'box:box2');
    await expect(page.getByTestId('reveal-panel')).toBeVisible();
    await expect(hint).toBeHidden();
    await closeReveal(page);
    expect((await xmas(page, (d) => d.state())).openedBoxes).toEqual(['box2']);
  });

  test('single tap on a wrapped box only hints to double-tap', async ({ page }) => {
    await tapObject(page, 'box:box4');
    await expect(page.getByTestId('toast')).toContainText('Chạm hai lần');
    await expect(page.getByTestId('tear-hint')).toBeHidden();
    expect((await xmas(page, (d) => d.giftState())).phase).toBe('idle');
  });

  test('cancel mid-tear restores the box and writes no state', async ({ page }) => {
    await xmas(page, (d) => d.beginTear('box3'));
    const hint = page.getByTestId('tear-hint');
    await expect(hint).toContainText(LABEL[seqOf('box3')[0]]);
    await swipe(page, seqOf('box3')[0]);
    await expect(hint).toHaveAttribute('data-step', '1');
    await page.getByTestId('tear-cancel').click();
    await expect(hint).toBeHidden();
    await expect.poll(() => xmas(page, (d) => d.giftState().phase)).toBe('idle');
    await expect.poll(() => xmas(page, (d) => d.gestureMode())).toBe('orbit');
    expect((await xmas(page, (d) => d.state())).openedBoxes).toEqual([]);
    await xmas(page, (d) => d.giftsIdle());

    // Starting again begins from step 1.
    await xmas(page, (d) => d.beginTear('box3'));
    await expect(hint).toHaveAttribute('data-step', '0');
    await expect(hint).toContainText(LABEL[seqOf('box3')[0]]);

    await page.reload();
    expect(await waitReady(page)).toBe(true);
    expect((await xmas(page, (d) => d.state())).openedBoxes).toEqual([]);
  });

  for (const [id, kind] of Object.entries(FIXED_MAP) as Array<[BoxId, string]>) {
    test(`opens ${id} → ${kind} reveal`, async ({ page }) => {
      await xmas(page, (d, b) => d.beginTear(b as string), id);
      await tearOpen(page, id);
      await expect(page.getByTestId('reveal-caption')).toHaveText(giftOf(kind).caption);
      const panel = page.getByTestId('reveal-panel');

      switch (kind) {
        case 'jumpscare': {
          // The scare is gone once the panel shows; the cute photo is loaded.
          await expect(page.getByTestId('jumpscare')).toHaveCount(0);
          await expect
            .poll(() =>
              panel.getByTestId('reveal-image').evaluate((i: HTMLImageElement) => i.naturalWidth),
            )
            .toBeGreaterThan(0);
          break;
        }
        case 'bts-tickets': {
          const tickets = page.getByTestId('ticket');
          await expect(tickets).toHaveCount(2);
          await tickets.last().click(); // the front ticket is drawn last
          await expect(tickets.last()).toHaveClass(/is-flipped/);
          await expect(tickets.last()).toContainText(giftOf(kind).caption);
          break;
        }
        case 'toy': {
          await expect(panel.getByTestId('reveal-badge')).toHaveText('18+');
          expect(
            await page.evaluate(() => {
              const d = (
                window as unknown as {
                  __xmas: { three: { scene: { getObjectByName(n: string): unknown } } };
                }
              ).__xmas;
              return !!d.three.scene.getObjectByName('gift-toy');
            }),
          ).toBe(true);
          break;
        }
        case 'jungkook': {
          // Legendary card pull: charge → burst → card → idle, then a tap bounces the card.
          const legend = page.getByTestId('legend');
          await expect(legend).toHaveAttribute('data-phase', 'idle');
          await expect(legend).toHaveAttribute('data-seen', 'charge,burst,card,idle');
          await expect(page.locator('.legend__fx')).toHaveCount(2);
          // The cut-out has a transparent background and an opaque body.
          await expect.poll(() => imageAlpha(page)).toEqual({ corner: 0, body: 255 });
          const bounce = page.locator('.legend__bounce');
          expect(await bounce.evaluate((e: HTMLElement) => e.style.transform)).toBe('');
          await page.getByTestId('legend-card').click();
          await expect
            .poll(() => bounce.evaluate((e: HTMLElement) => e.style.transform))
            .not.toBe('');
          break;
        }
        case 'frog-hotpot': {
          await expect(page.getByTestId('voucher-stamp')).toBeHidden();
          await page.getByTestId('voucher').click();
          await expect(page.getByTestId('voucher-stamp')).toBeVisible();
          await expect(page.getByTestId('voucher-stamp')).toHaveText('ĐÃ NHẬN');
          break;
        }
      }

      await closeReveal(page);
      expect((await xmas(page, (d) => d.state())).openedBoxes).toEqual([id]);
      // Every reveal cleans up after itself: no stray nodes in the stage.
      await expect(page.locator('.reveal-stage > *')).toHaveCount(0);
      if (kind === 'jungkook') await expect(page.locator('.legend, .legend__fx')).toHaveCount(0);
      if (kind === 'toy') {
        expect(
          await page.evaluate(() => {
            const d = (
              window as unknown as {
                __xmas: { three: { scene: { getObjectByName(n: string): unknown } } };
              }
            ).__xmas;
            return !!d.three.scene.getObjectByName('gift-toy');
          }),
        ).toBe(false);
      }
    });
  }

  // Owner feedback 2026-12-22: the toy must sit in the middle of the phone screen (or of the free
  // area above the panel when the panel is tall) and never leave the screen while it spins.
  for (const vp of [
    { width: 430, height: 932 },
    { width: 375, height: 667 },
  ]) {
    test.describe(() => {
      // The viewport is set when the context is created: resizing a live WebKit page only to a taller
      // height (iPhone profile 430×740 → 430×932) grows innerHeight but not the hit-test area, so
      // anything below y=740 (the reveal close button) becomes unclickable (`<html> intercepts`).
      test.use({ viewport: vp });
      test(`toy floats centred on ${vp.width}×${vp.height} and stays on screen`, async ({
        page,
      }) => {
        await xmas(page, (d) => d.beginTear('box3'));
        await tearOpen(page, 'box3');
        const sample = () =>
          page.evaluate(() => {
            type V3 = {
              x: number;
              y: number;
              clone(): V3;
              set(x: number, y: number, z: number): V3;
              applyMatrix4(m: unknown): V3;
              project(c: unknown): V3;
            };
            type MeshLike = {
              matrixWorld: unknown;
              updateWorldMatrix(p: boolean, c: boolean): void;
              geometry: {
                boundingBox: { min: V3; max: V3; getCenter(v: V3): V3 };
                computeBoundingBox(): void;
                attributes: {
                  position: {
                    count: number;
                    getX(i: number): number;
                    getY(i: number): number;
                    getZ(i: number): number;
                  };
                };
              };
            };
            const d = (
              window as unknown as {
                __xmas: {
                  three: {
                    scene: { getObjectByName(n: string): MeshLike | undefined };
                    camera: unknown;
                  };
                };
              }
            ).__xmas;
            const mesh = d.three.scene.getObjectByName('gift-toy')!;
            const cam = d.three.camera;
            mesh.updateWorldMatrix(true, false);
            const g = mesh.geometry;
            g.computeBoundingBox();
            const W = innerWidth;
            const H = innerHeight;
            const c = g.boundingBox
              .getCenter(g.boundingBox.min.clone())
              .applyMatrix4(mesh.matrixWorld)
              .project(cam);
            const p = g.attributes.position;
            const v = g.boundingBox.min.clone();
            let minX = Infinity,
              maxX = -Infinity,
              minY = Infinity,
              maxY = -Infinity;
            for (let i = 0; i < p.count; i++) {
              v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(mesh.matrixWorld).project(cam);
              const sx = ((v.x + 1) / 2) * W;
              const sy = ((1 - v.y) / 2) * H;
              minX = Math.min(minX, sx);
              maxX = Math.max(maxX, sx);
              minY = Math.min(minY, sy);
              maxY = Math.max(maxY, sy);
            }
            const panel = document.querySelector('[data-testid="reveal-panel"]')!;
            const layer = document.querySelector('[data-testid="reveal-layer"]')!;
            const pad = parseFloat(getComputedStyle(layer).paddingTop) || 0;
            const panelTop = panel.getBoundingClientRect().top;
            // Screen centre while the panel leaves ≥ 25 % of the height below it; for taller panels
            // slide up (keeping that 25 %) until the middle of the free area above the panel.
            const targetY = Math.min(H / 2, Math.max((pad + panelTop) / 2, panelTop - 0.25 * H));
            return { cy: ((1 - c.y) / 2) * H, targetY, H, W, minX, maxX, minY, maxY, panelTop };
          });
        // Let the camera fly-in and the easing settle.
        await expect
          .poll(
            async () => {
              const s = await sample();
              return Math.abs(s.cy - s.targetY) / s.H;
            },
            { timeout: 15_000 },
          )
          .toBeLessThan(0.08);
        for (let k = 0; k < 10; k++) {
          const s = await sample();
          expect(Math.abs(s.cy - s.targetY) / s.H, JSON.stringify(s)).toBeLessThan(0.08);
          expect(s.minX, JSON.stringify(s)).toBeGreaterThanOrEqual(0);
          expect(s.maxX, JSON.stringify(s)).toBeLessThanOrEqual(s.W);
          expect(s.minY, JSON.stringify(s)).toBeGreaterThanOrEqual(0);
          // Not hidden behind the panel either.
          expect(s.maxY, JSON.stringify(s)).toBeLessThanOrEqual(s.panelTop);
          await page.waitForTimeout(200);
        }
        await closeReveal(page);
      });
    });
  }

  // Owner feedback 2026-12-22: the Jungkook card (+ the head popping out of it) sits in the middle
  // of the free area above the panel on every phone size.
  for (const vp of [
    { width: 430, height: 932 },
    { width: 375, height: 667 },
  ]) {
    test.describe(() => {
      test.use({ viewport: vp }); // not setViewportSize: see the toy test above
      test(`jungkook card centred in the free area on ${vp.width}×${vp.height}`, async ({
        page,
      }) => {
        await xmas(page, (d) => d.beginTear('box4'));
        await tearOpen(page, 'box4');
        await expect(page.getByTestId('legend')).toHaveAttribute('data-phase', 'idle');
        const sample = () =>
          page.evaluate(() => {
            const legend = document.querySelector<HTMLElement>('[data-testid="legend"]')!;
            const card = document
              .querySelector('[data-testid="legend-card"]')!
              .getBoundingClientRect();
            const panel = document.querySelector('[data-testid="reveal-panel"]')!;
            const layer = document.querySelector('[data-testid="reveal-layer"]')!;
            const pad = parseFloat(getComputedStyle(layer).paddingTop) || 0;
            const pop = parseFloat(legend.style.getPropertyValue('--pop'));
            const panelTop = panel.getBoundingClientRect().top;
            return {
              H: innerHeight,
              W: innerWidth,
              top: card.top - pop,
              bottom: card.bottom,
              left: card.left,
              right: card.right,
              target: (pad + panelTop) / 2,
              pad,
              panelTop,
            };
          });
        await expect
          .poll(async () => {
            const s = await sample();
            return Math.abs((s.top + s.bottom) / 2 - s.target) / s.H;
          })
          .toBeLessThan(0.08);
        const s = await sample();
        const info = JSON.stringify(s);
        expect(Math.abs((s.left + s.right) / 2 - s.W / 2) / s.W, info).toBeLessThan(0.08);
        expect(s.top, info).toBeGreaterThanOrEqual(s.pad - 1);
        expect(s.bottom, info).toBeLessThanOrEqual(s.panelTop + 1);
        expect(s.left, info).toBeGreaterThanOrEqual(0);
        expect(s.right, info).toBeLessThanOrEqual(s.W);
        expect(s.right - s.left, info).toBeGreaterThan(0.5 * s.W);
        // The white glint sweeps all the way across and leaves the card (it used to park mid-chest).
        const glint = await page.evaluate(() => {
          const g = document.querySelector('.legend__glint')!.getBoundingClientRect();
          const c = document.querySelector('[data-testid="legend-card"]')!.getBoundingClientRect();
          return { glintLeft: g.left, cardRight: c.right };
        });
        expect(glint.glintLeft, JSON.stringify(glint)).toBeGreaterThanOrEqual(glint.cardRight - 1);
        await closeReveal(page);
      });
    });
  }

  test('jungkook reveal respects reduced motion (debug flag)', async ({ page }) => {
    await xmas(page, (d) => (d.flags.reducedMotion = true));
    await xmas(page, (d) => d.beginTear('box4'));
    await tearOpen(page, 'box4');
    const legend = page.getByTestId('legend');
    await expect(legend).toHaveClass(/is-reduced/);
    await expect(legend).toHaveAttribute('data-seen', 'card,idle');
    await expect(page.locator('.legend__fx')).toHaveCount(0);
    await expect.poll(() => imageAlpha(page)).toEqual({ corner: 0, body: 255 });
    await closeReveal(page);
    await expect(page.locator('.reveal-stage > *')).toHaveCount(0);
  });

  test('opening all 5 celebrates once', async ({ page }) => {
    // Five full tears: ~1 min locally, slower on CI's software GL.
    test.setTimeout(180_000);
    const ids = Object.keys(FIXED_MAP) as BoxId[];
    for (const [i, id] of ids.entries()) {
      await xmas(page, (d, b) => d.beginTear(b as string), id);
      await tearOpen(page, id);
      await closeReveal(page);
      const left = ids.length - i - 1;
      await expect(page.getByTestId('toast')).toContainText(
        left > 0 ? `Còn ${left} hộp quà nữa` : 'Em đã mở hết quà rồi',
      );
    }
    expect((await xmas(page, (d) => d.state())).openedBoxes.sort()).toEqual(ids);
  });

  test('jumpscare respects reduced motion (debug flag)', async ({ page }) => {
    await xmas(page, (d) => {
      d.flags.reducedMotion = true;
      d.setAnimationSpeed(1);
    });
    await xmas(page, (d) => d.beginTear('box1'));
    for (const dir of seqOf('box1')) {
      await expect(page.getByTestId('tear-hint')).toContainText(LABEL[dir]);
      await swipe(page, dir);
    }
    const scare = page.getByTestId('jumpscare');
    await expect(scare).toBeVisible();
    await expect(scare).toHaveClass(/is-reduced/);
    await expect(scare).not.toHaveClass(/is-shaking/);
    await expect(page.getByTestId('reveal-title')).toHaveText('BÙM!');
    await expect(scare).toHaveCount(0);
  });
});
