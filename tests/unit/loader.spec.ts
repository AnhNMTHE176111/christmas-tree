import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  collectImageUrls,
  createProgressTracker,
  LOAD_WEIGHTS,
  preloadAssets,
  settleWithTimeout,
  webFontCssReady,
  weightedProgress,
} from '@/loader';
import { content } from '@/content';

const g = (done: number, total: number) => ({ done, total });

describe('weightedProgress', () => {
  it('weights assets 50 %, scene 30 %, audio 20 %', () => {
    expect(LOAD_WEIGHTS).toEqual({ assets: 0.5, scene: 0.3, audio: 0.2 });
    expect(weightedProgress({ assets: g(0, 10), scene: g(0, 3), audio: g(0, 1) })).toBe(0);
    expect(weightedProgress({ assets: g(10, 10), scene: g(0, 3), audio: g(0, 1) })).toBeCloseTo(
      0.5,
    );
    expect(weightedProgress({ assets: g(0, 10), scene: g(3, 3), audio: g(0, 1) })).toBeCloseTo(0.3);
    expect(weightedProgress({ assets: g(0, 10), scene: g(0, 3), audio: g(1, 1) })).toBeCloseTo(0.2);
    expect(weightedProgress({ assets: g(5, 10), scene: g(1, 2), audio: g(0, 1) })).toBeCloseTo(
      0.25 + 0.15,
    );
    expect(weightedProgress({ assets: g(10, 10), scene: g(3, 3), audio: g(1, 1) })).toBe(1);
  });

  it('treats an empty group as complete', () => {
    expect(weightedProgress({ assets: g(0, 4), scene: g(0, 0), audio: g(0, 0) })).toBeCloseTo(0.5);
    expect(weightedProgress({ assets: g(0, 0), scene: g(0, 0), audio: g(0, 0) })).toBe(1);
  });

  it('clamps over-counting and bad weights', () => {
    expect(weightedProgress({ assets: g(20, 10), scene: g(9, 3), audio: g(5, 1) })).toBe(1);
    expect(
      weightedProgress(
        { assets: g(1, 2), scene: g(0, 1), audio: g(0, 1) },
        { assets: 0, scene: 0, audio: 0 },
      ),
    ).toBe(1);
  });
});

describe('createProgressTracker', () => {
  it('reports monotonic increases and reaches 1', () => {
    const seen: number[] = [];
    const t = createProgressTracker({ assets: 2, scene: 1, audio: 1 }, (p) => seen.push(p));
    t.complete('assets');
    t.complete('audio');
    t.complete('scene');
    t.complete('assets');
    t.complete('assets'); // extra completion is ignored
    expect(seen.map((v) => +v.toFixed(3))).toEqual([0.25, 0.45, 0.75, 1]);
    expect(t.value()).toBe(1);
  });
});

describe('settleWithTimeout', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('resolves ok when the item finishes in time', async () => {
    const p = settleWithTimeout('a', () => Promise.resolve(), 1000);
    await expect(p).resolves.toBe('ok');
  });

  it('counts a hanging item as done after the timeout, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const p = settleWithTimeout('slow.webp', () => new Promise(() => {}), 10_000);
    let outcome: string | undefined;
    void p.then((o) => (outcome = o));
    await vi.advanceTimersByTimeAsync(9_999);
    expect(outcome).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(outcome).toBe('timeout');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('slow.webp'));
  });

  it('never rejects on errors (sync or async)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(settleWithTimeout('x', () => Promise.reject(new Error('boom')))).resolves.toBe(
      'error',
    );
    await expect(
      settleWithTimeout('y', () => {
        throw new Error('sync');
      }),
    ).resolves.toBe('error');
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

/** Fake Image: decode() behaviour is chosen per URL. */
class FakeImage {
  static behaviour: Record<string, 'ok' | 'hang' | 'error'> = {};
  static created: string[] = [];
  decoding = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private url = '';
  set src(v: string) {
    this.url = v;
    FakeImage.created.push(v);
  }
  get src() {
    return this.url;
  }
  decode(): Promise<void> {
    const b = FakeImage.behaviour[this.url] ?? 'ok';
    if (b === 'ok') return Promise.resolve();
    if (b === 'error') {
      queueMicrotask(() => this.onerror?.());
      return Promise.reject(new Error('decode'));
    }
    return new Promise(() => {});
  }
}

describe('preloadAssets', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeImage.behaviour = {};
    FakeImage.created = [];
    vi.stubGlobal('Image', FakeImage);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('loads everything, reports weighted progress and ends at exactly 1', async () => {
    const seen: number[] = [];
    const order: string[] = [];
    const res = preloadAssets({
      images: ['a.webp', 'b.webp'],
      audio: async () => {
        order.push('audio');
      },
      tasks: [() => void order.push('t1'), async () => void order.push('t2')],
      onProgress: (p) => seen.push(p),
    });
    await vi.runAllTimersAsync();
    await expect(res).resolves.toEqual({ timedOut: [], failed: [] });
    expect(FakeImage.created).toEqual(['a.webp', 'b.webp']);
    expect(order).toEqual(expect.arrayContaining(['audio', 't1', 't2']));
    expect(order.indexOf('t1')).toBeLessThan(order.indexOf('t2'));
    expect(seen.at(-1)).toBe(1);
    for (let i = 1; i < seen.length; i++) expect(seen[i]!).toBeGreaterThan(seen[i - 1]!);
  });

  it('does not block on a hanging image: it times out after 10 s and still reaches 100 %', async () => {
    FakeImage.behaviour['slow.webp'] = 'hang';
    const seen: number[] = [];
    let done = false;
    const res = preloadAssets({
      images: ['fast.webp', 'slow.webp'],
      onProgress: (p) => seen.push(p),
    });
    void res.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(9_000);
    expect(done).toBe(false);
    // fast image done; scene and audio groups are empty → 0.5*0.5 + 0.3 + 0.2
    expect(seen.at(-1)).toBeCloseTo(0.75);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(done).toBe(true);
    await expect(res).resolves.toEqual({ timedOut: ['slow.webp'], failed: [] });
    expect(seen.at(-1)).toBe(1);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('slow.webp'));
  });

  it('counts a broken image as done (failed)', async () => {
    FakeImage.behaviour['broken.webp'] = 'error';
    const res = preloadAssets({ images: ['broken.webp'] });
    await vi.runAllTimersAsync();
    await expect(res).resolves.toEqual({ timedOut: [], failed: ['broken.webp'] });
  });

  it('honours a custom timeout for tasks', async () => {
    const res = preloadAssets({ images: [], tasks: [() => new Promise(() => {})], timeoutMs: 500 });
    await vi.advanceTimersByTimeAsync(500);
    await expect(res).resolves.toEqual({ timedOut: ['scene task #1'], failed: [] });
  });

  it('gives the audio item its own (shorter) timeout', async () => {
    let done = false;
    const res = preloadAssets({
      images: [],
      audio: () => new Promise(() => {}),
      tasks: [() => new Promise<void>((r) => setTimeout(r, 4000))],
      audioTimeoutMs: 1000,
    }).then((r) => {
      done = true;
      return r;
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(done).toBe(false); // the scene task is still running
    await vi.advanceTimersByTimeAsync(3000);
    await expect(res).resolves.toEqual({ timedOut: ['audio'], failed: [] });
  });

  it('reports 1 even when there is nothing to load', async () => {
    const seen: number[] = [];
    const res = preloadAssets({ images: [], onProgress: (p) => seen.push(p) });
    await vi.runAllTimersAsync();
    await res;
    expect(seen).toEqual([1]);
  });
});

describe('webFontCssReady', () => {
  it('waits for non-blocking font stylesheets that have not loaded yet', async () => {
    const listeners: Record<string, () => void> = {};
    const pending = {
      sheet: null,
      addEventListener: (type: string, cb: () => void) => (listeners[type] = cb),
    };
    const loaded = { sheet: {}, addEventListener: () => undefined };
    const doc = { querySelectorAll: () => [loaded, pending] } as unknown as Document;
    let done = false;
    const p = webFontCssReady(doc).then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    listeners.error!(); // a failed stylesheet must not block either
    await p;
    expect(done).toBe(true);
  });

  it('resolves at once without a document or stylesheets', async () => {
    await expect(webFontCssReady(undefined)).resolves.toBeUndefined();
    const doc = { querySelectorAll: () => [] } as unknown as Document;
    await expect(webFontCssReady(doc)).resolves.toBeUndefined();
  });
});

describe('collectImageUrls', () => {
  it('collects card and gift images (incl. extra images), de-duplicated', () => {
    const urls = collectImageUrls(content);
    expect(urls).toContain('/images/cards/01.webp');
    expect(urls).toContain('/images/cards/07.webp');
    expect(urls).toContain('/images/gifts/jumpscare.webp');
    expect(urls).toContain('/images/gifts/jumpscare-after.webp');
    expect(urls.filter((u) => u.includes('/cards/'))).toHaveLength(7);
    expect(new Set(urls).size).toBe(urls.length);
    // Non-image extras ("2 ghế cạnh nhau") are not URLs.
    expect(urls.every((u) => u.startsWith('/images/'))).toBe(true);
  });
});
