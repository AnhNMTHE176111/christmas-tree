import { expect, test, type Page } from '@playwright/test';
import { content } from '../../src/content';
import {
  boot,
  doubleTapObject,
  skipIfNoWebGL,
  tapAt,
  trackErrors,
  waitReady,
  xmas,
  type SwipeDir,
} from './helpers';

/**
 * QA pass robustness (task 3): device rotation while things are open, tab hidden / visible, input
 * spam, reload in the middle of a tear, and WebGL context loss.
 */
const MAP = {
  box1: 'jumpscare',
  box2: 'bts-tickets',
  box3: 'toy',
  box4: 'jungkook',
  box5: 'chicken-feet',
} as const;
const seqOf = (id: string) => content.boxes.find((b) => b.id === id)!.tearSequence;
const PORTRAIT = { width: 430, height: 739 };
const LANDSCAPE = { width: 739, height: 430 };

async function expectInViewport(page: Page, testId: string) {
  const vp = page.viewportSize()!;
  await expect
    .poll(
      async () => {
        const b = await page.getByTestId(testId).boundingBox();
        return (
          !!b &&
          b.x >= -1 &&
          b.y >= -1 &&
          b.x + b.width <= vp.width + 1 &&
          b.y + b.height <= vp.height + 1
        );
      },
      { message: `${testId} inside ${vp.width}×${vp.height}` },
    )
    .toBe(true);
}

const storedState = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('xmas-tree:v1') ?? '{}') as {
        openedBoxes?: string[];
        viewedCards?: number[];
      },
  );

async function setVisibility(page: Page, state: 'hidden' | 'visible') {
  await page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => s === 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
}

test.describe('robustness', () => {
  let errors: string[] = [];
  test.beforeEach(async ({ page }, testInfo) => {
    errors = trackErrors(page);
    const ready = await boot(page);
    await skipIfNoWebGL(page, testInfo, ready);
    await xmas(page, (d, m) => d.setGiftMap(m as Record<string, string>), MAP);
  });
  test.afterEach(() => {
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('portrait ↔ landscape while the scene, a card and a tear are active', async ({ page }) => {
    test.setTimeout(120_000);
    // Scene: camera re-fits, stays finite.
    await page.setViewportSize(LANDSCAPE);
    await expect.poll(() => xmas(page, (d) => Number.isFinite(d.camera().distance))).toBe(true);
    await page.setViewportSize(PORTRAIT);

    // Card overlay open across both rotations.
    await xmas(page, (d) => d.openCard(1));
    await page.setViewportSize(LANDSCAPE);
    await expect(page.getByTestId('card-overlay')).toBeVisible();
    await expectInViewport(page, 'card-close');
    await page.setViewportSize(PORTRAIT);
    await expectInViewport(page, 'card-close');
    await page.getByTestId('card-close').click();
    await expect(page.getByTestId('card-overlay')).toBeHidden();
    await expect.poll(() => xmas(page, (d) => d.gestureMode())).toBe('orbit');

    // Tear: rotate between swipes, finish, reveal panel fits.
    await xmas(page, (d) => d.beginTear('box2'));
    const seq = seqOf('box2');
    await xmas(page, (d, a) => d.tearSwipe(a as SwipeDir), seq[0]);
    await page.setViewportSize(LANDSCAPE);
    await expect(page.getByTestId('tear-hint')).toHaveAttribute('data-step', '1');
    await xmas(page, (d, a) => d.tearSwipe(a as SwipeDir), seq[1]);
    await page.setViewportSize(PORTRAIT);
    await expect(page.getByTestId('tear-hint')).toHaveAttribute('data-step', '2');
    await xmas(page, (d, a) => d.tearSwipe(a as SwipeDir), seq[2]);
    await expect(page.getByTestId('reveal-panel')).toBeVisible();
    await page.setViewportSize(LANDSCAPE);
    await expectInViewport(page, 'reveal-close');
    await page.setViewportSize(PORTRAIT);
    await expectInViewport(page, 'reveal-close');
    await page.getByTestId('reveal-close').click();
    await expect.poll(() => xmas(page, (d) => d.giftState().phase)).toBe('idle');
    await expect.poll(() => xmas(page, (d) => d.gestureMode())).toBe('orbit');
  });

  test('tab hidden / visible: state is saved at once, the render loop keeps a sane clock', async ({
    page,
  }) => {
    await xmas(page, (d) => d.openCard(2));
    await setVisibility(page, 'hidden');
    // Saved immediately (no debounce) when the tab hides: iOS may kill it without a pagehide.
    expect((await storedState(page)).viewedCards).toContain(2);
    await setVisibility(page, 'visible');
    await xmas(page, (d) => d.closeOverlay());
    await expect(page.getByTestId('card-overlay')).toBeHidden();
    await expect.poll(() => xmas(page, (d) => d.perf().fps)).toBeGreaterThan(0);
  });

  test('spam: double taps, swipes, card taps and pager swipes stay consistent', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    // Two double taps in a row on the same box → one tear.
    await doubleTapObject(page, 'box:box3');
    const pos = await xmas(page, (d) => d.screenPositionOf('box:box3'));
    await tapAt(page, pos.x, pos.y);
    await tapAt(page, pos.x, pos.y);
    await expect(page.getByTestId('tear-hint')).toBeVisible();
    await expect(page.locator('.tear-hint')).toHaveCount(1);
    expect((await xmas(page, (d) => d.giftState())).boxId).toBe('box3');

    // Correct + extra swipes fired in one burst → exactly one opening.
    const seq = seqOf('box3');
    await page.evaluate(
      (dirs) => {
        const d = (window as unknown as { __xmas: { tearSwipe(s: string): Promise<void> } }).__xmas;
        for (const s of dirs) void d.tearSwipe(s);
      },
      [seq[0], seq[0], seq[1], 'up', 'left', seq[2], seq[2], seq[2]],
    );
    await expect.poll(() => xmas(page, (d) => d.revealOpen()), { timeout: 20_000 }).toBe(true);
    expect((await xmas(page, (d) => d.state())).openedBoxes).toEqual(['box3']);
    await page.getByTestId('reveal-close').click();
    await page
      .getByTestId('reveal-close')
      .click({ force: true })
      .catch(() => undefined);
    await expect.poll(() => xmas(page, (d) => d.giftState().phase)).toBe('idle');

    // Card: tap it 3× fast → one overlay; pager swipe spam → consistent hidden card.
    await xmas(page, (d) => d.faceObject('card:1'));
    const c = await xmas(page, (d) => d.screenPositionOf('card:1'));
    expect(c.visible).toBe(true);
    for (let i = 0; i < 3; i++) await tapAt(page, c.x, c.y);
    await expect(page.getByTestId('card-overlay')).toBeVisible();
    await expect(page.locator('.card-overlay')).toHaveCount(1);
    for (let i = 0; i < 4; i++) await page.getByTestId('card-next').click({ force: true });
    await expect.poll(() => xmas(page, (d) => d.overlayOpen())).toBe(true);
    // Wait until the flow is idle, then exactly the shown card is hidden in 3D.
    await xmas(page, (d) =>
      d.openCard(Number(document.querySelector('.card-panel')!.getAttribute('data-card-id'))),
    );
    const shown = Number(await page.locator('.card-panel').getAttribute('data-card-id'));
    for (let id = 1; id <= 6; id++)
      await expect
        .poll(() => xmas(page, (d, i) => d.cardVisibility(i as number), id))
        .toBe(id === shown ? 0 : 1);
    for (let i = 0; i < 3; i++)
      await page
        .getByTestId('card-close')
        .click({ force: true })
        .catch(() => undefined);
    await expect(page.getByTestId('card-overlay')).toBeHidden();
    await expect.poll(() => xmas(page, (d) => d.gestureMode())).toBe('orbit');
    for (let id = 1; id <= 6; id++)
      await expect.poll(() => xmas(page, (d, i) => d.cardVisibility(i as number), id)).toBe(1);
  });

  test('reload mid-tear: not opened ⇒ still wrapped; lid opened ⇒ box opened', async ({ page }) => {
    test.setTimeout(120_000);
    // Two of three swipes, then reload: nothing was saved, the box tears from step 0 again.
    await xmas(page, (d) => d.beginTear('box2'));
    const s2 = seqOf('box2');
    await xmas(page, (d, a) => d.tearSwipe(a as SwipeDir), s2[0]);
    await xmas(page, (d, a) => d.tearSwipe(a as SwipeDir), s2[1]);
    await page.reload();
    expect(await waitReady(page)).toBe(true);
    expect((await xmas(page, (d) => d.state())).openedBoxes).toEqual([]);
    await xmas(page, (d) => d.beginTear('box2'));
    await expect(page.getByTestId('tear-hint')).toHaveAttribute('data-step', '0');
    await xmas(page, (d) => d.closeOverlay()); // cancel
    await expect.poll(() => xmas(page, (d) => d.giftState().phase)).toBe('idle');

    // Third swipe: the lid opens and the box is persisted at that moment (no debounce) — reload
    // before the reveal shows and it stays opened, showing its gift instead of tearing.
    await xmas(page, (d) => d.beginTear('box5'));
    for (const dir of seqOf('box5')) await xmas(page, (d, a) => d.tearSwipe(a as SwipeDir), dir);
    await expect.poll(async () => (await storedState(page)).openedBoxes).toContain('box5');
    await page.reload();
    expect(await waitReady(page)).toBe(true);
    expect((await xmas(page, (d) => d.state())).openedBoxes).toEqual(['box5']);
    await xmas(page, (d) => d.beginTear('box5')); // ignored for an opened box
    expect((await xmas(page, (d) => d.giftState())).phase).toBe('idle');
    await xmas(page, (d) => d.showGift('box5'));
    await expect(page.getByTestId('reveal-panel')).toBeVisible();
    await expect(page.getByTestId('tear-hint')).toBeHidden();
  });

  test('WebGL context loss: polite note, then reload with progress kept', async ({ page }) => {
    await xmas(page, (d) => d.openCard(4));
    await xmas(page, (d) => d.closeOverlay());
    await xmas(page, (d) => d.three.renderer.forceContextLoss());
    await expect(page.getByTestId('context-lost')).toBeVisible();
    const reloaded = page.waitForEvent('load');
    await xmas(page, (d) => d.three.renderer.forceContextRestore());
    await reloaded;
    expect(await waitReady(page)).toBe(true);
    expect((await xmas(page, (d) => d.state())).viewedCards).toEqual([4]);
    await expect(page.getByTestId('context-lost')).toHaveCount(0);
  });
});
