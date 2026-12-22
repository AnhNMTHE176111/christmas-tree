// Dev-only visual probe: renders the scene in headless Chromium (iPhone viewport) and saves shots.
// Usage: node scripts/probe.mjs <out.png> [js-to-eval-before-shot] [extra-query]
// Env: VIEWPORT=WxH, DESKTOP=1, PROBE_URL, PROBE_WAIT=ms (extra wait before the shot).
import { chromium, devices } from '@playwright/test';
const [out = 'test-results/probe.png', code = '', query = '&tier=high'] = process.argv.slice(2);
const browser = await chromium.launch({
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
// VIEWPORT=430x932 overrides the iPhone viewport (Playwright's iPhone 14 Pro Max is 430×739).
const [vw, vh] = (process.env.VIEWPORT ?? '').split('x').map(Number);
const ctx = await browser.newContext(
  process.env.DESKTOP
    ? { viewport: { width: 1280, height: 800 } }
    : {
        ...devices['iPhone 14 Pro Max'],
        ...(vw && vh ? { viewport: { width: vw, height: vh } } : {}),
      },
);
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console.error', m.text()));
await page.goto(`${process.env.PROBE_URL ?? "http://localhost:4173"}/?debug=1${query}`);
await page.waitForFunction(() => window.__xmas?.ready === true, null, { timeout: 20000 });
if (code) console.log('eval:', await page.evaluate(code));
await page.waitForTimeout(Number(process.env.PROBE_WAIT ?? 800));
await page.screenshot({ path: out });
console.log('perf', JSON.stringify(await page.evaluate(() => window.__xmas.perf())));
await browser.close();
