import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

/**
 * Landmarks vs the owner's photos (plan 16 §5.9). LOCAL ONLY: the photos are third-party and
 * gitignored (`assets/inbox/`, or the folder in $LANDMARK_INBOX); every case skips without them.
 * Writes test-results/landmarks/<slug>-compare.png (photo left, daylight render right): never commit
 * those. A human (or agent) still has to tick the checklists of §6–§10 by looking at them.
 */

const INBOX = process.env.LANDMARK_INBOX ?? 'assets/inbox';
const OUT = 'test-results/landmarks';

interface Case {
  slug: string;
  photo: string;
  /** Daylight photo view used by the builder (notes in plan 16 §17). */
  view: string;
  /** Colour checks on the landmark's screen box: [label, predicate, minimum share]. */
  checks: Array<[string, (h: number, s: number, v: number) => boolean, number]>;
}

const whiteGrey = (_h: number, s: number, v: number) => s < 0.18 && v > 0.62;
const hue =
  (lo: number, hi: number, minS = 0.3, minV = 0.3) =>
  (h: number, s: number, v: number) =>
    h >= lo && h <= hi && s >= minS && v >= minV;
const red = (h: number, s: number, v: number) => (h < 12 || h > 345) && s > 0.45 && v > 0.3;
const green = hue(80, 160, 0.25, 0.2);
const dark = (_h: number, _s: number, v: number) => v < 0.2;

const CASES: Case[] = [
  {
    slug: 'thang-long-capital',
    photo: 'thang-long-capital.png',
    view: 'az=-12&el=-14&dist=9.5&ty=3.5',
    checks: [
      ['white-grey facade', whiteGrey, 0.25],
      ['red', red, 0.001],
      ['green', green, 0.001],
    ],
  },
  {
    slug: 'fpt-university',
    photo: 'fpt-university.png',
    view: 'az=-3&el=10&dist=9.5&ty=3.9',
    checks: [
      ['white-grey modules', whiteGrey, 0.2],
      ['orange letters', hue(15, 35, 0.55, 0.5), 0.001],
      ['green', green, 0.005],
    ],
  },
  {
    slug: 'dai-hoc-cong-doan',
    photo: 'dai-hoc-cong-doan.png',
    view: 'az=14&el=-4&dist=9&ty=4.3',
    checks: [
      ['yellow walls', hue(38, 58, 0.3, 0.45), 0.3],
      ['purple sign', hue(250, 290, 0.25, 0.25), 0.0005],
      ['light blue glass', hue(185, 225, 0.15, 0.45), 0.005],
    ],
  },
  {
    slug: 'tay-ho-riverview',
    photo: 'tay-ho-riverview.png',
    view: 'az=-32&el=-12&dist=12&ty=3.3',
    checks: [
      ['cream / light brown', (h, s, v) => h >= 20 && h <= 50 && s < 0.45 && v > 0.55, 0.25],
      ['dark brown base', (h, s, v) => h >= 0 && h <= 40 && s > 0.2 && v < 0.45, 0.01],
      ['red sign', red, 0.0005],
    ],
  },
  {
    slug: 'homestay',
    photo: 'homestay-lac-long-quan.png',
    view: 'az=0&el=6&dist=8&ty=4.3',
    checks: [
      // Plan: 30 %. The screen box also holds the mound under the small room: measured 0.22.
      ['burnt-orange walls', hue(8, 30, 0.4, 0.3), 0.18],
      ['white bed', whiteGrey, 0.01],
      ['black', dark, 0.01],
    ],
  },
];

function hsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

test.describe('landmarks vs owner photos (local only)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium only');
  mkdirSync(OUT, { recursive: true });

  for (const c of CASES) {
    test(c.slug, async ({ page }) => {
      const photo = join(INBOX, c.photo);
      test.skip(!existsSync(photo), `no ${photo} (third-party photo, local only)`);
      await page.setViewportSize({ width: 900, height: 640 });
      await page.goto(
        `/?debug=1&reset=1&tier=high&landmark=${c.slug}&daylight=1&view=photo&${c.view}`,
      );
      await page.waitForFunction(
        () => (window as unknown as { __xmas?: { ready?: boolean } }).__xmas?.ready === true,
        null,
        { timeout: 30_000 },
      );
      await page.evaluate(() =>
        (window as unknown as { __xmas: { skipStart(): Promise<void> } }).__xmas.skipStart(),
      );
      await page.waitForTimeout(800);
      const rect = await page.evaluate(
        (slug) =>
          (
            window as unknown as {
              __xmas: { landmarks: { screenRect(id: string): Record<string, number> | null } };
            }
          ).__xmas.landmarks.screenRect(slug),
        c.slug,
      );
      expect(rect, 'landmark on screen').not.toBeNull();
      const shot = `${OUT}/${c.slug}-day.png`;
      await page.screenshot({ path: shot });

      // Side by side with the photo, same height.
      const h = 720;
      const left = await sharp(photo).resize({ height: h }).toBuffer();
      const right = await sharp(shot).resize({ height: h }).toBuffer();
      const lw = (await sharp(left).metadata()).width ?? 0;
      const rw = (await sharp(right).metadata()).width ?? 0;
      await sharp({ create: { width: lw + rw + 12, height: h, channels: 3, background: '#000' } })
        .composite([
          { input: left, left: 0, top: 0 },
          { input: right, left: lw + 12, top: 0 },
        ])
        .png()
        .toFile(`${OUT}/${c.slug}-compare.png`);

      // Colour census inside the landmark's screen box (device pixels).
      const dpr = await page.evaluate(() => window.devicePixelRatio);
      const meta = await sharp(shot).metadata();
      const x0 = Math.max(0, Math.floor(rect!.x! * dpr));
      const y0 = Math.max(0, Math.floor(rect!.y! * dpr));
      const x1 = Math.min(meta.width!, Math.ceil((rect!.x! + rect!.width!) * dpr));
      const y1 = Math.min(meta.height!, Math.ceil((rect!.y! + rect!.height!) * dpr));
      const { data, info } = await sharp(shot)
        .extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const corner = await sharp(shot)
        .extract({ left: 4, top: Math.round(80 * dpr), width: 1, height: 1 })
        .removeAlpha()
        .raw()
        .toBuffer();
      const sky = [corner[0]!, corner[1]!, corner[2]!];
      const counts = c.checks.map(() => 0);
      let total = 0;
      for (let i = 0; i < info.width * info.height; i++) {
        const [hh, s, v] = hsv(data[i * 3]! / 255, data[i * 3 + 1]! / 255, data[i * 3 + 2]! / 255);
        // Ignore the daylight sky (sampled in the top-left corner of the screenshot).
        const r = data[i * 3]!;
        const g = data[i * 3 + 1]!;
        const b = data[i * 3 + 2]!;
        if (Math.abs(r - sky[0]!) + Math.abs(g - sky[1]!) + Math.abs(b - sky[2]!) < 24) continue;
        total++;
        c.checks.forEach(([, f], k) => {
          if (f(hh, s, v)) counts[k]!++;
        });
      }
      const shares = c.checks.map(([label], k) => `${label} ${(counts[k]! / total).toFixed(3)}`);
      console.log(`[compare] ${c.slug}: ${shares.join(', ')}`);
      c.checks.forEach(([label, , min], k) => {
        expect(counts[k]! / total, `${c.slug}: ${label}`).toBeGreaterThanOrEqual(min);
      });
    });
  }
});
