// Performance measurements for docs/perf-report.md (QA pass). Needs a preview server.
// Usage: node scripts/perf-measure.mjs <mode> [baseUrl=http://localhost:4181/]
// Modes: draw | memory | alloc | load | longtasks | all.  Env: GPU=swiftshader to use software GL,
// SOAK_S=180 (memory soak length), LOAD_RUNS=1.
import { chromium, devices } from '@playwright/test';

const mode = process.argv[2] ?? 'all';
const BASE = process.argv[3] ?? 'http://localhost:4181/';
const GPU_ARGS =
  process.env.GPU === 'swiftshader'
    ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--enable-gpu'];
const args = [...GPU_ARGS, '--ignore-gpu-blocklist', '--enable-precise-memory-info'];
const iPhone = { ...devices['iPhone 14 Pro Max'], viewport: { width: 430, height: 932 } };
const MAP = {
  box1: 'jumpscare',
  box2: 'bts-tickets',
  box3: 'toy',
  box4: 'jungkook',
  box5: 'chicken-feet',
};

async function open(query = '', ctxOpts = {}) {
  const browser = await chromium.launch({ args });
  const ctx = await browser.newContext({ ...iPhone, ...ctxOpts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console.error ' + m.text()));
  return { browser, ctx, page, errors, query };
}
const x = (page, fn, arg) => page.evaluate(fn, arg);

async function boot(page, query) {
  await page.goto(`${BASE}?debug=1&reset=1${query}`);
  await page.waitForFunction(() => window.__xmas?.ready === true, null, { timeout: 60000 });
  await x(page, () => window.__xmas.skipStart());
  await x(page, () => window.__xmas.flags && (window.__xmas.flags.reducedMotion = false));
}

/** Max draw calls / triangles over the next `ms`, sampled every frame. */
function sampleMax(page, ms) {
  return x(
    page,
    (ms) =>
      new Promise((resolve) => {
        let calls = 0;
        let tris = 0;
        const t0 = performance.now();
        const step = () => {
          const p = window.__xmas.perf();
          calls = Math.max(calls, p.drawCalls);
          tris = Math.max(tris, p.triangles);
          if (performance.now() - t0 < ms) requestAnimationFrame(step);
          else resolve({ calls, tris, fps: p.fps });
        };
        requestAnimationFrame(step);
      }),
    ms,
  );
}

async function tearOpen(page, box) {
  await x(page, (b) => window.__xmas.beginTear(b), box);
  for (let k = 0; k < 3; k++) {
    const dir = await page.getByTestId('tear-hint').getAttribute('data-dir');
    await x(page, (d) => window.__xmas.tearSwipe(d), dir);
    await page.waitForFunction(
      (k) => window.__xmas.giftState().step > k || window.__xmas.giftState().phase !== 'tearing',
      k,
    );
  }
  await page.getByTestId('reveal-panel').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForFunction(() => window.__xmas.revealOpen());
}

async function draw() {
  const rows = [];
  for (const tier of ['high', 'mid', 'low']) {
    const { browser, page, errors } = await open();
    await boot(page, `&tier=${tier}`);
    await page.waitForTimeout(1500);
    const idle = await sampleMax(page, 1000);
    await x(page, () => window.__xmas.openCard(1));
    await page.waitForTimeout(800);
    const card = await sampleMax(page, 1000);
    await x(page, () => window.__xmas.closeOverlay());
    await x(page, (m) => window.__xmas.setGiftMap(m), MAP);
    const reveal = {};
    for (const [box, kind] of Object.entries(MAP)) {
      await x(page, () => window.__xmas.setAnimationSpeed(2));
      const during = sampleMax(page, 6000);
      await tearOpen(page, box);
      const r = await during;
      const shown = await sampleMax(page, 800);
      reveal[kind] = { calls: Math.max(r.calls, shown.calls), tris: Math.max(r.tris, shown.tris) };
      await x(page, () => window.__xmas.closeOverlay());
    }
    rows.push({ tier, idle, card, reveal, errors: errors.length });
    await browser.close();
  }
  console.log(JSON.stringify({ draw: rows }, null, 1));
}

async function memSnapshot(page, cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  await page.waitForTimeout(200);
  await cdp.send('HeapProfiler.collectGarbage');
  const m = await cdp.send('Performance.getMetrics');
  const get = (n) => m.metrics.find((k) => k.name === n)?.value ?? 0;
  const three = await x(page, () => {
    const r = window.__xmas.three.renderer.info;
    return {
      geometries: r.memory.geometries,
      textures: r.memory.textures,
      programs: r.programs?.length ?? 0,
    };
  });
  const dom = await x(page, () => document.getElementsByTagName('*').length);
  return {
    heapMB: +(get('JSHeapUsedSize') / 1048576).toFixed(2),
    nodes: get('Nodes'),
    listeners: get('JSEventListeners'),
    domElements: dom,
    ...three,
  };
}

async function cycle(page) {
  for (let id = 1; id <= 6; id++) await x(page, (id) => window.__xmas.openCard(id), id);
  await x(page, () => window.__xmas.closeOverlay());
  await x(page, () => window.__xmas.openCard(7));
  await x(page, () => window.__xmas.closeOverlay());
  for (const box of Object.keys(MAP)) {
    await x(page, (b) => window.__xmas.showGift(b), box);
    await page.waitForFunction(() => window.__xmas.revealOpen());
    await x(page, () => window.__xmas.closeOverlay());
  }
}

async function memory() {
  const { browser, page, ctx, errors } = await open();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  await boot(page, '&tier=high');
  await page.waitForTimeout(1500);
  const out = { start: await memSnapshot(page, cdp) };
  await x(page, () => window.__xmas.setAnimationSpeed(8));
  for (let id = 1; id <= 6; id++) await x(page, (id) => window.__xmas.openCard(id), id);
  await x(page, () => window.__xmas.closeOverlay());
  await page.waitForFunction(() => window.__xmas.state().topUnlocked, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__xmas.starUnlocked());
  await x(page, () => window.__xmas.openCard(7));
  await x(page, () => window.__xmas.closeOverlay());
  await x(page, (m) => window.__xmas.setGiftMap(m), MAP);
  for (const box of Object.keys(MAP)) {
    await tearOpen(page, box);
    await x(page, () => window.__xmas.closeOverlay());
  }
  await page.waitForTimeout(1500);
  out.afterAll = await memSnapshot(page, cdp);
  const soakS = Number(process.env.SOAK_S ?? 180);
  const t0 = Date.now();
  let cycles = 0;
  out.soak = [];
  while (Date.now() - t0 < soakS * 1000) {
    // idle auto-rotate for 20 s, then one open/close cycle of everything
    await x(page, () => window.__xmas.setAnimationSpeed(1));
    await page.waitForTimeout(20000);
    await x(page, () => window.__xmas.setAnimationSpeed(8));
    await cycle(page);
    cycles++;
    out.soak.push({
      t: Math.round((Date.now() - t0) / 1000),
      cycles,
      ...(await memSnapshot(page, cdp)),
    });
  }
  out.errors = errors;
  console.log(JSON.stringify({ memory: out }, null, 1));
  await browser.close();
}

async function alloc() {
  const { browser, page, ctx } = await open();
  const cdp = await ctx.newCDPSession(page);
  await boot(page, '&tier=high');
  await page.waitForTimeout(2000);
  await cdp.send('HeapProfiler.enable');
  await cdp.send('HeapProfiler.collectGarbage');
  // Allocation rate with GC visible: sample usedJSHeapSize growth between GCs.
  await cdp.send('HeapProfiler.startSampling', {
    samplingInterval: 512,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  });
  const secs = 5;
  await page.waitForTimeout(secs * 1000);
  const { profile } = await cdp.send('HeapProfiler.stopSampling');
  const byFn = new Map();
  let total = 0;
  const walk = (n, stack) => {
    const cf = n.callFrame;
    const name = `${cf.functionName || '(anon)'} ${cf.url.split('/').pop()}:${cf.lineNumber}:${cf.columnNumber}`;
    if (n.selfSize) {
      total += n.selfSize;
      const key = `${name}  <=  ${stack.slice(-3).join(' < ')}`;
      byFn.set(key, (byFn.get(key) ?? 0) + n.selfSize);
    }
    for (const c of n.children) walk(c, [...stack, cf.functionName || '(anon)']);
  };
  walk(profile.head, []);
  const top = [...byFn.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25);
  const frames = await x(page, () => window.__xmas.perf().fps);
  console.log(
    JSON.stringify(
      {
        alloc: {
          seconds: secs,
          fps: frames,
          totalKB: Math.round(total / 1024),
          perSecondKB: Math.round(total / 1024 / secs),
          top: top.map(([k, v]) => [Math.round(v / 1024) + ' KB', k]),
        },
      },
      null,
      1,
    ),
  );
  await browser.close();
}

// Chrome DevTools presets (front_end/core/sdk/NetworkManager.ts).
const PROFILES = {
  'fast-4g': {
    latency: 60 * 2.75,
    downloadThroughput: ((9 * 1000 * 1000) / 8) * 0.9,
    uploadThroughput: ((1.5 * 1000 * 1000) / 8) * 0.9,
  },
  'slow-4g': {
    latency: 150 * 3.75,
    downloadThroughput: ((1.6 * 1000 * 1000) / 8) * 0.9,
    uploadThroughput: ((750 * 1000) / 8) * 0.9,
  },
  'slow-3g': {
    latency: 400 * 5,
    downloadThroughput: ((500 * 1000) / 8) * 0.8,
    uploadThroughput: ((500 * 1000) / 8) * 0.8,
  },
  none: null,
};

const LONGTASK_INIT = () => {
  window.__lt = [];
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        window.__lt.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) });
    }).observe({ type: 'longtask', buffered: true });
  } catch {
    /* unsupported */
  }
};

async function load() {
  const rows = [];
  for (const [name, cond] of Object.entries(PROFILES)) {
    const { browser, page, ctx } = await open();
    await page.addInitScript(LONGTASK_INIT);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    if (cond) await cdp.send('Network.emulateNetworkConditions', { offline: false, ...cond });
    const reqs = new Map();
    cdp.on('Network.responseReceived', (e) =>
      reqs.set(e.requestId, {
        url: e.response.url,
        type: e.type,
        mime: e.response.mimeType,
        status: e.response.status,
      }),
    );
    cdp.on('Network.loadingFinished', (e) => {
      const r = reqs.get(e.requestId);
      if (r) r.bytes = e.encodedDataLength;
    });
    const t0 = Date.now();
    await page.goto(`${BASE}?debug=1&reset=1`, { waitUntil: 'commit' });
    let enabledAt = null;
    let stuck = false;
    try {
      await page.waitForFunction(
        () => {
          const b = document.querySelector('[data-testid="start-button"]');
          return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true';
        },
        null,
        { timeout: 90000, polling: 50 },
      );
      enabledAt = Date.now() - t0;
    } catch {
      stuck = true;
    }
    const nav = await x(page, () => {
      const p = performance.getEntriesByType('paint');
      const fcp = p.find((e) => e.name === 'first-contentful-paint')?.startTime ?? null;
      const fp = p.find((e) => e.name === 'first-paint')?.startTime ?? null;
      return { fp: fp && Math.round(fp), fcp: fcp && Math.round(fcp), lt: window.__lt };
    });
    // Let late requests (bgm etc.) finish for the size breakdown.
    await page.waitForTimeout(name === 'slow-3g' ? 1000 : 3000);
    const breakdown = {};
    let total = 0;
    for (const r of reqs.values()) {
      if (!r.bytes) continue;
      const ext = /\.(js)$/.test(r.url)
        ? 'js'
        : /\.css|fonts\.googleapis/.test(r.url)
          ? 'css'
          : /woff2?|gstatic/.test(r.url)
            ? 'fonts'
            : /\.(webp|png|jpe?g)$/.test(r.url)
              ? 'images'
              : /\.mp3|audio/.test(r.url)
                ? 'audio'
                : r.type === 'Document'
                  ? 'html'
                  : 'other';
      breakdown[ext] = (breakdown[ext] ?? 0) + r.bytes;
      total += r.bytes;
    }
    const kb = (b) => Math.round(b / 1024);
    rows.push({
      profile: name,
      firstPaintMs: nav.fp,
      fcpMs: nav.fcp,
      startEnabledMs: enabledAt,
      stuck,
      totalKB: kb(total),
      breakdownKB: Object.fromEntries(Object.entries(breakdown).map(([k, v]) => [k, kb(v)])),
      longTasks: nav.lt.filter((t) => t.dur > 50),
    });
    if (name === 'none')
      rows.at(-1).requests = [...reqs.values()]
        .filter((r) => r.bytes)
        .map((r) => `${kb(r.bytes)} KB ${r.url.replace(/^https?:\/\/[^/]+/, '')}`);
    await browser.close();
  }
  console.log(JSON.stringify({ load: rows }, null, 1));
}

async function longtasks() {
  const { browser, page } = await open();
  await page.addInitScript(LONGTASK_INIT);
  await page.goto(`${BASE}?debug=1&reset=1&tier=high`);
  await page.waitForFunction(() => window.__xmas?.ready === true, null, { timeout: 60000 });
  const boot = await x(page, () => window.__lt.splice(0));
  await x(page, () => window.__xmas.skipStart());
  await page.waitForTimeout(1000);
  x(page, () => window.__lt.splice(0));
  const measure = async (label, fn) => {
    await x(page, () => window.__lt.splice(0));
    const t = Date.now();
    await fn();
    await page.waitForTimeout(300);
    const lt = await x(page, () => window.__lt.splice(0));
    return { label, ms: Date.now() - t, longTasks: lt.map((e) => e.dur) };
  };
  const res = [];
  res.push(
    await measure('first card open (1x speed)', () => x(page, () => window.__xmas.openCard(1))),
  );
  res.push(await measure('card close', () => x(page, () => window.__xmas.closeOverlay())));
  res.push(await measure('second card open', () => x(page, () => window.__xmas.openCard(2))));
  await x(page, () => window.__xmas.closeOverlay());
  await x(page, (m) => window.__xmas.setGiftMap(m), MAP);
  for (const [box, kind] of Object.entries(MAP)) {
    res.push(await measure(`gift ${kind} tear+reveal`, () => tearOpen(page, box)));
    res.push(
      await measure(`gift ${kind} close`, () => x(page, () => window.__xmas.closeOverlay())),
    );
  }
  console.log(JSON.stringify({ longtasks: { boot: boot.map((e) => e.dur), flows: res } }, null, 1));
  await browser.close();
}

const modes = { draw, memory, alloc, load, longtasks };
if (mode === 'all')
  for (const m of ['draw', 'alloc', 'longtasks', 'load', 'memory']) await modes[m]();
else await modes[mode]();
