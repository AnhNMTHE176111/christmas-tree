import { expect, test, type Page } from '@playwright/test';
import { content } from '../../src/content';
import { boot, skipIfNoWebGL, tapObject, trackErrors, waitReady, xmas } from './helpers';

const card = (id: number) => content.cards.find((c) => c.id === id)!;

async function expectCardShown(page: Page, id: number) {
  const overlay = page.getByTestId('card-overlay');
  await expect(overlay).toBeVisible();
  await expect(page.getByTestId('card-title')).toHaveText(card(id).title!);
  await expect(page.getByTestId('card-message')).toHaveText(card(id).message);
  await expect(overlay.locator('.card-panel')).toHaveAttribute('data-card-id', String(id));
}

test.describe('cards', () => {
  let errors: string[] = [];
  test.beforeEach(async ({ page }, testInfo) => {
    errors = trackErrors(page);
    const ready = await boot(page);
    await skipIfNoWebGL(page, testInfo, ready);
  });
  test.afterEach(() => {
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('real tap on card 1 opens it; prev/next wrap 1↔9 and skip 10; close', async ({ page }) => {
    await expect(page.getByTestId('progress-chip')).toHaveText('Đã mở 0/9 thiệp');
    await tapObject(page, 'card:1');

    await expectCardShown(page, 1);
    const panel = page.locator('.card-panel');
    await expect(panel).toHaveClass(/layout-side/);
    await expect(page.locator('#card-number')).toHaveText('THIỆP SỐ 1');
    await expect(page.getByTestId('card-image')).toHaveAttribute('src', /images\/cards\/01\.webp$/);
    await expect(page.getByTestId('card-page')).toHaveText('1 / 9');
    expect(await xmas(page, (d) => d.gestureMode())).toBe('locked');
    await expect.poll(() => xmas(page, (d) => d.state().viewedCards)).toEqual([1]);
    await expect(page.getByTestId('progress-chip')).toHaveText('Đã mở 1/9 thiệp');

    // The image actually loads from the build (no 404).
    await expect
      .poll(() =>
        page.getByTestId('card-image').evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);

    await page.getByTestId('card-next').click();
    await expectCardShown(page, 2);
    await expect(panel).toHaveClass(/layout-stack/);

    await page.getByTestId('card-prev').click();
    await expectCardShown(page, 1);
    await page.getByTestId('card-prev').click(); // wraps 1 → 9
    await expectCardShown(page, 9);
    await page.getByTestId('card-next').click(); // 9 → 1, skipping locked 10
    await expectCardShown(page, 1);

    await page.getByTestId('card-close').click();
    await expect(page.getByTestId('card-overlay')).toBeHidden();
    await expect.poll(() => xmas(page, (d) => d.gestureMode())).toBe('orbit');
    expect((await xmas(page, (d) => d.state().viewedCards)).sort()).toEqual([1, 2, 9]);
    await expect(page.getByTestId('progress-chip')).toHaveText('Đã mở 3/9 thiệp');
    expect(await xmas(page, (d) => d.state().topUnlocked)).toBe(false);
  });

  test('keyboard: arrows navigate, Esc closes', async ({ page }) => {
    await xmas(page, (d) => d.openCard(4));
    await expectCardShown(page, 4);
    await page.keyboard.press('ArrowRight');
    await expectCardShown(page, 5);
    // Esc is ignored while the page-flip animation runs; openCard(current) just waits for idle.
    await xmas(page, (d) => d.openCard(5));
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('card-overlay')).toBeHidden();
  });

  test('tapping the star before unlocking shakes and says how many are left', async ({ page }) => {
    await tapObject(page, 'star');
    await expect(page.getByTestId('toast')).toContainText('Còn 9 thiệp');
    await expect(page.getByTestId('card-overlay')).toBeHidden();
    expect(await xmas(page, (d) => d.starUnlocked())).toBe(false);

    await xmas(page, (d) => d.openCard(3));
    await xmas(page, (d) => d.closeOverlay());
    await tapObject(page, 'star');
    await expect(page.getByTestId('toast')).toContainText('Còn 8 thiệp');
  });

  test('opening all 9 unlocks the star; card 10 opens with the special layout; reload keeps it', async ({
    page,
  }) => {
    for (let id = 1; id <= 9; id++) {
      await xmas(page, (d, i) => d.openCard(i as number), id);
      await expectCardShown(page, id);
    }
    await expect(page.getByTestId('progress-chip')).toHaveText('Đã mở 9/9 thiệp');
    // The celebration waits until the 9th card is closed.
    expect(await xmas(page, (d) => d.state().topUnlocked)).toBe(false);
    await xmas(page, (d) => d.closeOverlay());

    await expect(page.getByTestId('toast')).toContainText('Ngôi sao');
    await expect.poll(() => xmas(page, (d) => d.state().topUnlocked)).toBe(true);
    expect(await xmas(page, (d) => d.starUnlocked())).toBe(true);
    await expect(page.getByTestId('progress-chip')).toHaveText(/Chạm vào ngôi sao/);

    // Now the pager includes card 10: 9 → next → 10.
    await xmas(page, (d) => d.openCard(9));
    await expect(page.getByTestId('card-page')).toHaveText('9 / 10');
    await xmas(page, (d) => d.closeOverlay());

    // Real tap on the unlocked star → card 10.
    await tapObject(page, 'star');
    const panel = page.locator('.card-panel');
    await expectCardShown(page, 10);
    await expect(panel).toHaveClass(/is-top/);
    await expect(page.getByTestId('card-love')).toBeVisible();
    await expect(page.getByTestId('card-love')).toContainText('Yêu em');
    await expect(page.getByTestId('card-close')).toBeHidden();
    await expect(page.locator('.card-panel__pager')).toBeHidden();
    await page.getByTestId('card-love').click();
    await expect(page.getByTestId('card-overlay')).toBeHidden();
    await expect(page.getByTestId('progress-chip')).toContainText('Đã đọc hết');

    const before = await xmas(page, (d) => d.state());
    expect(before.viewedCards).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    await page.reload();
    expect(await waitReady(page)).toBe(true);
    const after = await xmas(page, (d) => d.state());
    expect(after.viewedCards).toEqual(before.viewedCards);
    expect(after.topUnlocked).toBe(true);
    expect(after.seed).toBe(before.seed);
    expect(after.giftMap).toEqual(before.giftMap);
    expect(await xmas(page, (d) => d.starUnlocked())).toBe(true);
    await expect(page.getByTestId('progress-chip')).toContainText('Đã đọc hết');
  });

  test('card positions are stable across reloads (seeded)', async ({ page }) => {
    const pos = () =>
      xmas(page, (d) => {
        d.rotateTo(0);
        return [1, 5, 9].map((i) => d.screenPositionOf(`card:${i}`));
      });
    const a = await pos();
    await page.reload();
    expect(await waitReady(page)).toBe(true);
    const b = await pos();
    for (let i = 0; i < a.length; i++) {
      expect(b[i]!.x).toBeCloseTo(a[i]!.x, 0);
      expect(b[i]!.y).toBeCloseTo(a[i]!.y, 0);
    }
  });

  test('debug reset clears progress', async ({ page }) => {
    await xmas(page, (d) => d.openCard(2));
    await xmas(page, (d) => d.closeOverlay());
    await xmas(page, (d) => d.reset());
    expect((await xmas(page, (d) => d.state())).viewedCards).toEqual([]);
    await expect(page.getByTestId('progress-chip')).toHaveText('Đã mở 0/9 thiệp');
  });
});
