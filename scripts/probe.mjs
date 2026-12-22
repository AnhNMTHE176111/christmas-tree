// Dev-only visual probe: renders the scene in headless Chromium (iPhone viewport) and saves shots.
// Usage: node scripts/probe.mjs <out.png> [js-to-eval-before-shot]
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
const ctx = await browser.newContext(
  process.env.DESKTOP
    ? { viewport: { width: 1280, height: 800 } }
    : { ...devices['iPhone 14 Pro Max'] },
);
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console.error', m.text()));
await page.goto(`${process.env.PROBE_URL ?? "http://localhost:4173"}/?debug=1${query}`);
await page.waitForFunction(() => window.__xmas?.ready === true, null, { timeout: 20000 });
if (code) console.log('eval:', await page.evaluate(code));
await page.waitForTimeout(800);
await page.screenshot({ path: out });
console.log('perf', JSON.stringify(await page.evaluate(() => window.__xmas.perf())));
await browser.close();
