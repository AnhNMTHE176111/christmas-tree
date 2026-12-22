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
  box5: 'chicken-feet',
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
  await expect(page.getByTestId('reveal-panel')).toBeVisible();
  await expect(page.getByTestId('reveal-title')).toHaveText(giftOf(FIXED_MAP[id]).title);
  await expect(hint).toBeHidden();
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
          await expect
            .poll(() =>
              panel.getByTestId('reveal-image').evaluate((i: HTMLImageElement) => i.naturalWidth),
            )
            .toBeGreaterThan(0);
          await expect(page.locator('.hearts i')).toHaveCount(25);
          await panel.getByTestId('reveal-image').click();
          break;
        }
        case 'chicken-feet': {
          await expect(page.getByTestId('voucher-stamp')).toBeHidden();
          await page.getByTestId('voucher').click();
          await expect(page.getByTestId('voucher-stamp')).toBeVisible();
          await expect(page.getByTestId('voucher-stamp')).toHaveText('ĐÃ NHẬN');
          break;
        }
      }

      await closeReveal(page);
      expect((await xmas(page, (d) => d.state())).openedBoxes).toEqual([id]);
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
