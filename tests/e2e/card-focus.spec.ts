import { expect, test } from '@playwright/test';
import { boot, skipIfNoWebGL, tapObject, trackErrors, xmas } from './helpers';

/**
 * QA pass: while a card's overlay is open, its flipped 3D card must not sit huge behind the panel
 * (its striped back filled the top half of the screen). It fades out, a dim + blur backdrop keeps
 * the tree softly visible, and everything comes back on close / prev / next.
 */
test.describe('card focus', () => {
  let errors: string[] = [];
  test.beforeEach(async ({ page }, testInfo) => {
    errors = trackErrors(page);
    const ready = await boot(page);
    await skipIfNoWebGL(page, testInfo, ready);
  });
  test.afterEach(() => {
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('the opened 3D card fades out behind the panel and returns on close', async ({ page }) => {
    await tapObject(page, 'card:1');
    await expect(page.getByTestId('card-overlay')).toBeVisible();
    await expect.poll(() => xmas(page, (d) => d.cardVisibility(1))).toBe(0);
    // Other cards are untouched.
    expect(await xmas(page, (d) => d.cardVisibility(2))).toBe(1);

    // Dim + blur backdrop behind the panel.
    const backdrop = page.locator('.card-overlay__backdrop');
    const filter = await backdrop.evaluate((el) => {
      const cs = getComputedStyle(el);
      return cs.backdropFilter || cs.getPropertyValue('-webkit-backdrop-filter');
    });
    expect(filter).toMatch(/blur\(/);
    await expect.poll(() => backdrop.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');

    // next: card 1 comes back on the tree, card 2 fades out.
    await page.getByTestId('card-next').click();
    await expect(page.locator('.card-panel')).toHaveAttribute('data-card-id', '2');
    await expect.poll(() => xmas(page, (d) => d.cardVisibility(2))).toBe(0);
    await expect.poll(() => xmas(page, (d) => d.cardVisibility(1))).toBe(1);

    await page.getByTestId('card-close').click();
    await expect(page.getByTestId('card-overlay')).toBeHidden();
    await expect.poll(() => xmas(page, (d) => d.cardVisibility(2))).toBe(1);
    // The card is tappable again once the camera is back (gestures unlock after the flight).
    await expect.poll(() => xmas(page, (d) => d.gestureMode())).toBe('orbit');
    await tapObject(page, 'card:2');
    await expect(page.getByTestId('card-overlay')).toBeVisible();
    await expect(page.locator('.card-panel')).toHaveAttribute('data-card-id', '2');
    await expect.poll(() => xmas(page, (d) => d.cardVisibility(2))).toBe(0);
  });

  test('debug reset while a card was hidden shows every card again', async ({ page }) => {
    await xmas(page, (d) => d.openCard(3));
    await expect.poll(() => xmas(page, (d) => d.cardVisibility(3))).toBe(0);
    await xmas(page, (d) => d.closeOverlay());
    await xmas(page, (d) => d.reset());
    for (let id = 1; id <= 6; id++)
      await expect.poll(() => xmas(page, (d, i) => d.cardVisibility(i as number), id)).toBe(1);
  });
});
