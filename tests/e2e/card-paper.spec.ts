import { expect, test, type Page } from '@playwright/test';
import { charmsFor } from '../../src/cards/card-charms';
import { shouldShowTitle } from '../../src/cards/card-title';
import { content, TOP_CARD_ID } from '../../src/content';
import { boot, skipIfNoWebGL, trackErrors, xmas } from './helpers';

/** Plan 15: no duplicate title, ruled letter paper with handwriting, charms that cover nothing. */

const hanging = content.cards.filter((c) => c.id !== TOP_CARD_ID);
const cardById = (id: number) => content.cards.find((c) => c.id === id)!;
const card0Message = content.cards[0]!.message;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface PaperReport {
  fontFamily: string;
  fontReady: boolean;
  lineHeight: number;
  rulePitch: number;
  fontSize: number;
  textBoxes: Box[];
  buttons: { id: string; box: Box }[];
  image: Box;
  charms: { kind: string; position: string; box: Box; pointerEvents: string }[];
}

/** Geometry of the open card, measured in the page. */
function paperReport(page: Page): Promise<PaperReport> {
  return page.evaluate(() => {
    const box = (r: DOMRect) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    const panel = document.querySelector('.card-panel')!;
    const msg = document.querySelector<HTMLElement>('.card-panel__message')!;
    const title = document.querySelector<HTMLElement>('.card-panel__title')!;
    const cs = getComputedStyle(msg);
    const textBoxes: ReturnType<typeof box>[] = [];
    for (const el of [msg, title]) {
      if (el.hidden) continue;
      const range = document.createRange();
      range.selectNodeContents(el);
      for (const r of range.getClientRects()) textBoxes.push(box(r));
    }
    const buttons = ['card-close', 'card-prev', 'card-next', 'card-love']
      .map((id) => ({ id, el: document.querySelector<HTMLElement>(`[data-testid="${id}"]`) }))
      .filter(({ el }) => el && el.getClientRects().length > 0)
      .map(({ id, el }) => ({ id, box: box(el!.getBoundingClientRect()) }));
    const charms = [...panel.querySelectorAll<HTMLElement>('.charm')].map((el) => ({
      kind: el.dataset.charm ?? '',
      position: [...el.classList].find((c) => /^charm--(hang|photo)-/.test(c)) ?? '',
      box: box(el.querySelector('.charm__art')!.getBoundingClientRect()),
      pointerEvents: getComputedStyle(el).pointerEvents,
    }));
    return {
      fontFamily: cs.fontFamily,
      fontReady: document.fonts.check(`${cs.fontSize} "Patrick Hand"`, 'Nguyệt thương'),
      lineHeight: parseFloat(cs.lineHeight),
      rulePitch: parseFloat(cs.backgroundSize.split(' ')[1] ?? '0'),
      fontSize: parseFloat(cs.fontSize),
      textBoxes,
      buttons,
      image: box(document.querySelector('[data-testid="card-image"]')!.getBoundingClientRect()),
      charms,
    };
  });
}

/** Charm art keeps ~4 px of transparent margin inside its box; ignore that much overlap. */
const SLACK = 4;
function overlaps(a: Box, b: Box, slack = SLACK): boolean {
  return (
    a.left + slack < b.right &&
    a.right - slack > b.left &&
    a.top + slack < b.bottom &&
    a.bottom - slack > b.top
  );
}

function expectPaper(r: PaperReport, id: number, isTop: boolean) {
  expect(r.fontFamily, 'handwriting font').toContain('Patrick Hand');
  expect(r.fontReady, 'Patrick Hand (Latin + Vietnamese) loaded').toBe(true);
  expect(r.fontSize).toBeGreaterThanOrEqual(19);
  expect(r.rulePitch, 'ruled line pitch == line-height').toBe(r.lineHeight);

  const expected = charmsFor(id, isTop);
  expect(r.charms.map((c) => c.kind).sort()).toEqual(expected.map((c) => c.charm).sort());
  if (!isTop) expect(r.charms.length).toBeGreaterThanOrEqual(2);
  // Central part of the photo, where faces usually are.
  const w = r.image.right - r.image.left;
  const h = r.image.bottom - r.image.top;
  const centre = {
    left: r.image.left + w * 0.25,
    right: r.image.right - w * 0.25,
    top: r.image.top + h * 0.2,
    bottom: r.image.bottom - h * 0.2,
  };
  for (const c of r.charms) {
    const label = `card ${id}: ${c.kind} (${c.position})`;
    expect(c.pointerEvents, label).toBe('none');
    for (const t of r.textBoxes) expect(overlaps(c.box, t), `${label} covers text`).toBe(false);
    for (const b of r.buttons)
      expect(overlaps(c.box, b.box, 0), `${label} covers ${b.id}`).toBe(false);
    expect(overlaps(c.box, centre, 0), `${label} covers the middle of the photo`).toBe(false);
  }
}

for (const viewport of [
  { width: 430, height: 932 },
  { width: 375, height: 667 },
]) {
  test.describe(`card paper & charms @ ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });
    let errors: string[] = [];
    test.beforeEach(async ({ page }, testInfo) => {
      errors = trackErrors(page);
      const ready = await boot(page);
      await skipIfNoWebGL(page, testInfo, ready);
    });
    test.afterEach(() => {
      expect(errors, errors.join('\n')).toEqual([]);
    });

    test('every card: title de-dup, handwriting on ruled lines, charms clear of content', async ({
      page,
    }) => {
      for (const card of hanging) {
        await xmas(page, (d, i) => d.openCard(i as number), card.id);
        await expect(page.locator('.card-panel')).toHaveAttribute('data-card-id', String(card.id));
        const title = page.getByTestId('card-title');
        if (shouldShowTitle(card)) await expect(title).toBeVisible();
        else await expect(title).toBeHidden();
        expectPaper(await paperReport(page), card.id, false);
      }

      // Unlock and check the top card's special set.
      await xmas(page, (d) => d.closeOverlay());
      await expect.poll(() => xmas(page, (d) => d.state().topUnlocked)).toBe(true);
      await xmas(page, (d, i) => d.openCard(i as number), TOP_CARD_ID);
      await expect(page.locator('.card-panel')).toHaveClass(/is-top/);
      const top = cardById(TOP_CARD_ID);
      if (shouldShowTitle(top)) await expect(page.getByTestId('card-title')).toBeVisible();
      expectPaper(await paperReport(page), TOP_CARD_ID, true);
    });

    test('on the target phone every shipped wish shows in full without scrolling', async ({
      page,
    }) => {
      test.skip(viewport.width !== 430, 'target device only (iPhone 14 Pro Max)');
      const fitsInFull = () =>
        page.evaluate(() => {
          const scroller = document.querySelector<HTMLElement>('.card-panel__text')!;
          const msg = document.querySelector<HTMLElement>('.card-panel__message')!;
          const blank = parseFloat(getComputedStyle(msg).paddingBottom) || 0;
          return scroller.scrollHeight - blank <= scroller.clientHeight + 1;
        });
      for (const card of hanging) {
        await xmas(page, (d, i) => d.openCard(i as number), card.id);
        await expect(page.locator('.card-panel')).toHaveAttribute('data-card-id', String(card.id));
        await expect.poll(fitsInFull, `card ${card.id} wish fits`).toBe(true);
      }
      await xmas(page, (d) => d.closeOverlay());
      await expect.poll(() => xmas(page, (d) => d.state().topUnlocked)).toBe(true);
      await xmas(page, (d, i) => d.openCard(i as number), TOP_CARD_ID);
      await expect(page.locator('.card-panel')).toHaveClass(/is-top/);
      await expect.poll(fitsInFull, 'top card wish fits').toBe(true);
    });

    test('a long wish with a title scrolls inside the card in both layouts', async ({ page }) => {
      const long = Array.from({ length: 5 }, () => card0Message).join(' ');
      for (const layout of ['side', 'stack'] as const) {
        const card = hanging.find((c) => c.layout === layout);
        if (!card) continue;
        await xmas(page, (d, i) => d.openCard(i as number), card.id);
        // Worst case for the layout: a long title and a wish far longer than the panel.
        const m = await page.evaluate((text) => {
          const title = document.querySelector<HTMLElement>('.card-panel__title')!;
          title.textContent = 'Một chút máu, cả trái tim';
          title.hidden = false;
          document.querySelector('.card-panel__message')!.textContent = text;
          const scroller = document.querySelector<HTMLElement>('.card-panel__text')!;
          const footer = document.querySelector<HTMLElement>('.card-panel__pager')!;
          const panel = document.querySelector<HTMLElement>('.card-panel')!;
          return {
            scrollable: scroller.scrollHeight > scroller.clientHeight + 1,
            textBottom: scroller.getBoundingClientRect().bottom,
            footerTop: footer.getBoundingClientRect().top,
            panelBottom: panel.getBoundingClientRect().bottom,
            panelTop: panel.getBoundingClientRect().top,
          };
        }, long);
        const label = `layout ${layout} (card ${card.id})`;
        expect(m.scrollable, `${label} scrolls`).toBe(true);
        expect(m.textBottom, `${label} text stays above the pager`).toBeLessThanOrEqual(
          m.footerTop + 1,
        );
        expect(m.panelBottom).toBeLessThanOrEqual(viewport.height);
        expect(m.panelTop).toBeGreaterThanOrEqual(0);
      }
    });
  });
}

test.describe('card charms motion', () => {
  test('keychains swing, but not with prefers-reduced-motion', async ({ page }, testInfo) => {
    const errors = trackErrors(page);
    const swingOf = () =>
      page.evaluate(() => {
        const el = document.querySelector('.charm__swing');
        return el ? getComputedStyle(el).animationName : null;
      });
    const ready = await boot(page);
    await skipIfNoWebGL(page, testInfo, ready);
    const id = hanging.find((c) =>
      charmsFor(c.id, false).some((p) => p.position.startsWith('hang-')),
    )!.id;
    await xmas(page, (d, i) => d.openCard(i as number), id);
    await expect.poll(swingOf).toBe('charm-swing');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(swingOf).toBe('none');
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
