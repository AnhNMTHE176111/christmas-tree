// Final QA screenshots (plan 13), iPhone 14 Pro Max CSS viewport 430×932. Needs a preview server.
// Usage: node scripts/qa-shots.mjs [baseUrl=http://127.0.0.1:4181/] [outDir=docs/screenshots]; ENGINE=webkit for WebKit.
import { chromium, webkit, devices } from '@playwright/test';
const BASE = process.argv[2] ?? 'http://127.0.0.1:4181/';
const OUT = process.argv[3] ?? 'docs/screenshots';
const engine = process.env.ENGINE === 'webkit' ? webkit : chromium;
const prefix = process.env.ENGINE === 'webkit' ? 'final-webkit-' : 'final-';
const browser = await engine.launch(
  process.env.ENGINE === 'webkit'
    ? {}
    : {
        args: [
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--enable-unsafe-swiftshader',
          '--ignore-gpu-blocklist',
        ],
      },
);
const ctx = await browser.newContext({
  ...devices['iPhone 14 Pro Max'],
  viewport: { width: 430, height: 932 },
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console.error ' + m.text()));
const shot = async (name) => {
  await page.screenshot({ path: `${OUT}/${prefix}${name}.png` });
  console.log('shot', name);
};
const x = (fn, arg) => page.evaluate(fn, arg);
const wait = (ms) => page.waitForTimeout(ms);

await page.goto(BASE + '?debug=1&reset=1&tier=high');
await page.waitForFunction(() => window.__xmas?.ready === true, null, { timeout: 60000 });
await wait(300);
await shot('start-screen');
const b = await page.getByTestId('start-button').boundingBox();
await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
await wait(1200);
await shot('intro');
await page.waitForFunction(() => window.__xmas.started(), null, { timeout: 30000 });
await wait(1500);
await shot('default-scene');

await x(() => window.__xmas.openCard(1));
await wait(1500);
await shot('card-open');
await x(() => window.__xmas.setAnimationSpeed(8));
for (let i = 2; i <= 6; i++) await x((i) => window.__xmas.openCard(i), i);
await x(() => window.__xmas.closeOverlay());
// Keep 8× until the celebration is done: under software GL frames can exceed GSAP's lag-smoothing
// threshold, which would stretch a 1× timeline to minutes.
await page.waitForFunction(() => window.__xmas.state().topUnlocked, null, { timeout: 90000 });
await x(() => window.__xmas.setAnimationSpeed(1));
await wait(2500);
await shot('star-unlocked');
await x(() => window.__xmas.openCard(7));
await wait(1800);
await shot('card-top');
await x(() => window.__xmas.closeOverlay());
await wait(800);

const MAP = {
  box1: 'jumpscare',
  box2: 'bts-tickets',
  box3: 'toy',
  box4: 'jungkook',
  box5: 'chicken-feet',
};
await x((m) => window.__xmas.setGiftMap(m), MAP);
let first = true;
for (const [box, kind] of Object.entries(MAP)) {
  await x((b) => window.__xmas.beginTear(b), box);
  await wait(900);
  // Read the expected direction from the hint and swipe it 3 times.
  for (let k = 0; k < 3; k++) {
    const dir = await page.getByTestId('tear-hint').getAttribute('data-dir');
    await x((d) => window.__xmas.tearSwipe(d), dir);
    await wait(700);
    if (first && k === 0) {
      await shot('tear-step');
      first = false;
    }
  }
  if (kind === 'jumpscare') {
    await wait(500);
    await shot('reveal-jumpscare-scare');
  }
  await page.getByTestId('reveal-panel').waitFor({ state: 'visible', timeout: 20000 });
  await wait(2200);
  await shot(`reveal-${kind}`);
  await x(() => window.__xmas.closeOverlay());
  await wait(900);
}
await wait(1500);
await shot('all-opened');
console.log('perf', JSON.stringify(await x(() => window.__xmas.perf())));
console.log('errors', errors.length ? errors.join('\n') : 'none');
await browser.close();
