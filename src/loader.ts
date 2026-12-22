import { assetUrl } from '@/config';
import type { Content } from '@/types';

/**
 * Asset preloader for the start screen (plan 10).
 * Progress is a weighted average of three groups: assets (images + fonts) 50 %, scene warm-up 30 %,
 * audio 20 %. Every item has its own timeout; a timed-out or failed item counts as done (it must
 * never block the recipient from entering) and is reported with console.warn.
 */

export type LoadGroup = 'assets' | 'scene' | 'audio';

export const LOAD_WEIGHTS: Readonly<Record<LoadGroup, number>> = {
  assets: 0.5,
  scene: 0.3,
  audio: 0.2,
};

/** Per-item timeout (plan 10). */
export const ASSET_TIMEOUT_MS = 10_000;

/**
 * How long the start button waits for the background music (QA perf pass). The 1.6 MB BGM is the
 * largest download; on slow links the user may start before it arrives and the music fades in when
 * it has loaded.
 */
export const AUDIO_GATE_MS = 6_000;

/** Font faces to warm up before the first overlay shows (plan 03). */
export const DEFAULT_FONTS: readonly string[] = [
  '700 1em "Dancing Script"',
  '400 1em "Be Vietnam Pro"',
  '600 1em "Be Vietnam Pro"',
  // Card wishes (plan 15), self-hosted via @fontsource/patrick-hand in src/cards/card-overlay.css.
  '400 1em "Patrick Hand"',
];

export interface GroupProgress {
  done: number;
  total: number;
}

/**
 * Pure weighting: 0..1 overall progress. A group with nothing to load counts as complete, so an
 * app without audio still reaches 100 %.
 */
export function weightedProgress(
  groups: Readonly<Record<LoadGroup, GroupProgress>>,
  weights: Readonly<Record<LoadGroup, number>> = LOAD_WEIGHTS,
): number {
  let sum = 0;
  let weightSum = 0;
  for (const key of Object.keys(weights) as LoadGroup[]) {
    const w = Math.max(0, weights[key]);
    const g = groups[key];
    const ratio = g.total > 0 ? Math.min(1, Math.max(0, g.done / g.total)) : 1;
    sum += w * ratio;
    weightSum += w;
  }
  if (weightSum <= 0) return 1;
  return Math.min(1, Math.max(0, sum / weightSum));
}

export interface ProgressTracker {
  /** Mark one item of a group as finished (success, failure or timeout alike). */
  complete(group: LoadGroup): void;
  value(): number;
}

/** Counts finished items and reports monotonic weighted progress. Pure (no DOM). */
export function createProgressTracker(
  totals: Readonly<Record<LoadGroup, number>>,
  onProgress?: (p: number) => void,
  weights: Readonly<Record<LoadGroup, number>> = LOAD_WEIGHTS,
): ProgressTracker {
  const groups: Record<LoadGroup, GroupProgress> = {
    assets: { done: 0, total: totals.assets },
    scene: { done: 0, total: totals.scene },
    audio: { done: 0, total: totals.audio },
  };
  // Last value reported; starts at 0 so the first completed item is always reported.
  let last = 0;
  return {
    complete(group) {
      const g = groups[group];
      g.done = Math.min(g.total, g.done + 1);
      const p = weightedProgress(groups, weights);
      if (p > last) {
        last = p;
        onProgress?.(p);
      }
    },
    value: () => last,
  };
}

export type ItemOutcome = 'ok' | 'timeout' | 'error';

/**
 * Runs `start()` but never waits longer than `ms`. Never rejects: resolves 'ok', 'timeout' or
 * 'error' (the last two log a console.warn).
 */
export function settleWithTimeout(
  label: string,
  start: () => Promise<unknown>,
  ms: number = ASSET_TIMEOUT_MS,
): Promise<ItemOutcome> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (outcome: ItemOutcome, detail?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (outcome === 'timeout') console.warn(`[xmas] preload timed out after ${ms} ms: ${label}`);
      if (outcome === 'error') console.warn(`[xmas] preload failed: ${label}`, detail);
      resolve(outcome);
    };
    const timer = setTimeout(() => finish('timeout'), ms);
    let p: Promise<unknown>;
    try {
      p = Promise.resolve(start());
    } catch (e) {
      finish('error', e);
      return;
    }
    p.then(
      () => finish('ok'),
      (e: unknown) => finish('error', e),
    );
  });
}

/** Loads and decodes one image (decode() keeps the first texture upload jank-free). */
export function loadImage(url: string): Promise<void> {
  const img = new Image();
  img.decoding = 'async';
  const loaded = new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`image failed: ${url}`));
  });
  img.src = url;
  if (typeof img.decode === 'function') {
    // decode() rejects for broken images but also, in some browsers, for images that load fine
    // but cannot be decoded off-thread yet; fall back to the load event in that case.
    return img.decode().catch(() => loaded);
  }
  return loaded;
}

/**
 * Resolves once every web-font stylesheet (index.html loads Google Fonts non-blocking) has loaded
 * or failed, so document.fonts.load() knows their @font-face rules.
 */
export function webFontCssReady(doc: Document | undefined = globalThis.document): Promise<void> {
  if (!doc) return Promise.resolve();
  const links = Array.from(
    doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href*="fonts.googleapis"]'),
  );
  return Promise.all(
    links.map((l) =>
      l.sheet
        ? undefined
        : new Promise<void>((resolve) => {
            l.addEventListener('load', () => resolve(), { once: true });
            l.addEventListener('error', () => resolve(), { once: true });
          }),
    ),
  ).then(() => undefined);
}

/**
 * document.fonts.load for one CSS font shorthand; resolves immediately without the API. Pass `text`
 * to load the unicode-range subsets that text needs (e.g. Vietnamese: without it only Latin loads).
 */
export function loadFont(spec: string, text?: string): Promise<void> {
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  if (!fonts || typeof fonts.load !== 'function') return Promise.resolve();
  return webFontCssReady().then(() => fonts.load(spec, text).then(() => undefined));
}

/** Lets the browser paint (and handle the tap) between scene warm-up chunks. */
export function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    const ric = (
      globalThis as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      }
    ).requestIdleCallback;
    if (typeof ric === 'function') ric(() => resolve(), { timeout: 50 });
    else setTimeout(resolve, 0);
  });
}

export interface PreloadOptions {
  /** Absolute/base-resolved URLs (see collectImageUrls). */
  images: readonly string[];
  /** CSS font shorthands for document.fonts.load, e.g. '700 1em "Dancing Script"'. */
  fonts?: readonly string[];
  /** Background music load (e.g. resolves on Howler `load`). Counts 20 %. */
  audio?: () => Promise<void>;
  /** Scene warm-up chunks (textures, geometry, shader compile). Run one by one, each in its own task. */
  tasks?: ReadonlyArray<() => Promise<void> | void>;
  onProgress?: (p: number) => void;
  /** Per-item timeout, default ASSET_TIMEOUT_MS. */
  timeoutMs?: number;
  /** Timeout of the audio item, default `timeoutMs`. */
  audioTimeoutMs?: number;
}

export interface PreloadResult {
  /** Labels of items that hit the timeout. */
  timedOut: string[];
  /** Labels of items that failed (error / broken image). */
  failed: string[];
}

/** Preload everything the first minute of the experience needs. Never rejects. */
export async function preloadAssets(opts: PreloadOptions): Promise<PreloadResult> {
  const fonts = opts.fonts ?? [];
  const tasks = opts.tasks ?? [];
  const ms = opts.timeoutMs ?? ASSET_TIMEOUT_MS;
  const tracker = createProgressTracker(
    {
      assets: opts.images.length + fonts.length,
      scene: tasks.length,
      audio: opts.audio ? 1 : 0,
    },
    opts.onProgress,
  );
  const result: PreloadResult = { timedOut: [], failed: [] };
  const run = async (
    group: LoadGroup,
    label: string,
    start: () => Promise<unknown>,
    timeout: number = ms,
  ) => {
    const outcome = await settleWithTimeout(label, start, timeout);
    if (outcome === 'timeout') result.timedOut.push(label);
    if (outcome === 'error') result.failed.push(label);
    tracker.complete(group);
  };

  const jobs: Promise<void>[] = [];
  for (const url of opts.images) jobs.push(run('assets', url, () => loadImage(url)));
  for (const spec of fonts) jobs.push(run('assets', `font ${spec}`, () => loadFont(spec)));
  const audio = opts.audio;
  if (audio) jobs.push(run('audio', 'audio', audio, opts.audioTimeoutMs ?? ms));
  jobs.push(
    (async () => {
      for (let i = 0; i < tasks.length; i++) {
        // Yield first too: the caller (app boot) finishes its own task before the first chunk, so
        // boot, each warm-up chunk and the first frame are separate main-thread tasks.
        await yieldToMain();
        const task = tasks[i]!;
        await run('scene', `scene task #${i + 1}`, async () => task());
      }
    })(),
  );
  await Promise.all(jobs);
  // Always finish on exactly 100 % (tracker only emits increases).
  if (tracker.value() < 1) opts.onProgress?.(1);
  return result;
}

const IMAGE_EXT = /\.(?:webp|png|jpe?g|gif|avif)$/i;

/** Every image the cards and gifts will show, base-resolved and de-duplicated. */
export function collectImageUrls(c: Pick<Content, 'cards' | 'gifts'>): string[] {
  const paths: string[] = [];
  for (const card of c.cards) paths.push(card.image);
  for (const gift of c.gifts) {
    if (gift.image) paths.push(gift.image);
    for (const v of Object.values(gift.extra ?? {})) if (IMAGE_EXT.test(v)) paths.push(v);
  }
  return [...new Set(paths.filter((p) => p.trim() !== '').map(assetUrl))];
}
