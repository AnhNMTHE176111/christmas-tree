import { CARD_COUNT, TOP_CARD_ID } from '@/content';
import type { Content, GiftKind } from '@/types';
import { seededRng, shuffle } from './rng';

/** localStorage key (plan 09). Bump the suffix only with a migration. */
export const STORAGE_KEY = 'xmas-tree:v1';
const PERSIST_DEBOUNCE_MS = 50;
/** Salt so the gift shuffle does not correlate with card placement (same seed). */
const GIFT_MAP_SALT = 0x9e3779b9;

export interface PersistedState {
  version: 1;
  /** Random on first visit; drives card placement and the gift map. */
  seed: number;
  /** Card ids (1..CARD_COUNT) that have been opened at least once. */
  viewedCards: number[];
  /** Star / top card unlocked (every hanging card viewed). */
  topUnlocked: boolean;
  /** boxId → gift kind, assigned randomly once. */
  giftMap: Record<string, GiftKind>;
  openedBoxes: string[];
  muted: boolean;
  /** First-drag hint ("Kéo để xoay cây") already shown/dismissed. */
  seenHint: boolean;
  /** ISO timestamp of the first visit. */
  firstVisitAt: string;
}

/** Minimal Storage subset so tests can inject a fake / throwing storage. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type Listener = (state: Readonly<PersistedState>, prev: Readonly<PersistedState>) => void;

export interface Store {
  get(): Readonly<PersistedState>;
  set(partial: Partial<PersistedState>): void;
  subscribe(fn: Listener): () => void;
  // Named actions
  markCardViewed(id: number): void;
  /** Sets topUnlocked if every hanging card was viewed. Returns whether the top is unlocked now. */
  unlockTop(): boolean;
  markBoxOpened(id: string): void;
  /** Force the box → gift assignment (debug / e2e). Rejected (returns false) unless it maps every box
   * to a distinct content gift kind. */
  setGiftMap(map: Record<string, GiftKind>): boolean;
  setMuted(muted: boolean): void;
  setSeenHint(): void;
  /** Clear storage and start over with a new seed. */
  reset(): void;
  // Derived
  viewedCount19(): number;
  isCardViewed(id: number): boolean;
  isTopUnlocked(): boolean;
  isBoxOpened(id: string): boolean;
  allBoxesOpened(): boolean;
  /** Write pending changes immediately (used on pagehide). */
  flush(): void;
  /** True when localStorage is unusable and the store only lives in memory. */
  readonly inMemory: boolean;
}

// ---------------------------------------------------------------------------------------------
// Storage access with in-memory fallback (Safari private mode, disabled storage, quota...)

function memoryStorage(): StorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
  };
}

/**
 * Wrap a storage so any throw switches permanently to memory (console.warn once).
 * `getStorage` is lazy because merely touching `window.localStorage` can throw.
 */
export type SafeStorage = StorageLike & { readonly failed: boolean };

export function safeStorage(getStorage: () => StorageLike | null | undefined): SafeStorage {
  const mem = memoryStorage();
  let backing: StorageLike | null = null;
  let failed = false;
  const fail = (e: unknown) => {
    if (!failed) console.warn('[xmas] localStorage unavailable, using in-memory state', e);
    failed = true;
    backing = mem;
  };
  try {
    backing = getStorage() ?? null;
    if (!backing) fail(new Error('no localStorage'));
    else {
      // Probe write access (Safari private mode used to throw QuotaExceededError here).
      const probe = `${STORAGE_KEY}:probe`;
      backing.setItem(probe, '1');
      backing.removeItem(probe);
    }
  } catch (e) {
    fail(e);
  }
  const call = <T>(fn: (s: StorageLike) => T, fallback: (s: StorageLike) => T): T => {
    try {
      return fn(backing ?? mem);
    } catch (e) {
      fail(e);
      return fallback(mem);
    }
  };
  return {
    get failed() {
      return failed;
    },
    getItem: (k) =>
      call(
        (s) => s.getItem(k),
        (s) => s.getItem(k),
      ),
    setItem: (k, v) =>
      call(
        (s) => s.setItem(k, v),
        (s) => s.setItem(k, v),
      ),
    removeItem: (k) =>
      call(
        (s) => s.removeItem(k),
        (s) => s.removeItem(k),
      ),
  };
}

// ---------------------------------------------------------------------------------------------
// Load / validate

export function randomSeed(): number {
  try {
    return crypto.getRandomValues(new Uint32Array(1))[0]! >>> 0;
  } catch {
    return Math.floor(Math.random() * 0xffffffff) >>> 0;
  }
}

/** Deterministic box → gift assignment for a seed (shuffle of the content's kinds). */
export function makeGiftMap(content: Content, seed: number): Record<string, GiftKind> {
  const kinds = shuffle(
    content.gifts.map((g) => g.kind),
    seededRng((seed ^ GIFT_MAP_SALT) >>> 0),
  );
  const map: Record<string, GiftKind> = {};
  content.boxes.forEach((box, i) => {
    const kind = kinds[i];
    if (kind) map[box.id] = kind;
  });
  return map;
}

/** giftMap must use exactly the content's box ids and each content gift kind exactly once. */
export function giftMapMatches(map: unknown, content: Content): map is Record<string, GiftKind> {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return false;
  const rec = map as Record<string, unknown>;
  const boxIds = content.boxes.map((b) => b.id).sort();
  const keys = Object.keys(rec).sort();
  if (keys.length !== boxIds.length || keys.some((k, i) => k !== boxIds[i])) return false;
  const kinds = content.gifts.map((g) => g.kind as string).sort();
  const values = keys.map((k) => rec[k]);
  if (!values.every((v): v is string => typeof v === 'string')) return false;
  const sorted = (values as string[]).slice().sort();
  return sorted.length === kinds.length && sorted.every((v, i) => v === kinds[i]);
}

export function freshState(
  content: Content,
  seed = randomSeed(),
  now = new Date(),
): PersistedState {
  return {
    version: 1,
    seed,
    viewedCards: [],
    topUnlocked: false,
    giftMap: makeGiftMap(content, seed),
    openedBoxes: [],
    muted: false,
    seenHint: false,
    firstVisitAt: now.toISOString(),
  };
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Parse + validate a stored JSON string. Corrupt / missing / wrong-version data → fresh state.
 * Individually bad fields are repaired instead of throwing everything away; a giftMap that doesn't
 * match the current content is regenerated while every other field is kept (plan 09).
 */
export function parseState(raw: string | null, content: Content): PersistedState {
  if (!raw) return freshState(content);
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return freshState(content);
  }
  if (!isObj(data) || data.version !== 1) return freshState(content);
  const seed =
    typeof data.seed === 'number' && Number.isFinite(data.seed) ? data.seed >>> 0 : randomSeed();
  const base = freshState(content, seed);

  const viewed = Array.isArray(data.viewedCards)
    ? [...new Set(data.viewedCards)].filter(
        (n): n is number => Number.isInteger(n) && n >= 1 && n <= CARD_COUNT,
      )
    : [];
  const boxIds = new Set(content.boxes.map((b) => b.id));
  const opened = Array.isArray(data.openedBoxes)
    ? [...new Set(data.openedBoxes)].filter(
        (b): b is string => typeof b === 'string' && boxIds.has(b),
      )
    : [];
  const giftMap = giftMapMatches(data.giftMap, content) ? { ...data.giftMap } : base.giftMap;
  const viewedAll = Array.from({ length: CARD_COUNT - 1 }, (_, i) => i + 1).every((id) =>
    viewed.includes(id),
  );

  return {
    version: 1,
    seed,
    viewedCards: viewed.sort((a, b) => a - b),
    topUnlocked: data.topUnlocked === true && viewedAll,
    giftMap,
    openedBoxes: opened,
    muted: data.muted === true,
    seenHint: data.seenHint === true,
    firstVisitAt:
      typeof data.firstVisitAt === 'string' && !Number.isNaN(Date.parse(data.firstVisitAt))
        ? data.firstVisitAt
        : base.firstVisitAt,
  };
}

export function loadState(content: Content, storage: StorageLike): PersistedState {
  return parseState(storage.getItem(STORAGE_KEY), content);
}

// ---------------------------------------------------------------------------------------------
// Store

export interface StoreOptions {
  /** Defaults to window.localStorage wrapped with the in-memory fallback. */
  storage?: StorageLike;
  /** Debounce for writes (ms). 0 writes synchronously. */
  debounceMs?: number;
}

export function defaultStorage(): SafeStorage {
  return safeStorage(() => (typeof window !== 'undefined' ? window.localStorage : null));
}

export function createStore(content: Content, opts: StoreOptions = {}): Store {
  const wrapped =
    opts.storage && 'failed' in opts.storage
      ? (opts.storage as SafeStorage)
      : opts.storage
        ? safeStorage(() => opts.storage)
        : defaultStorage();
  const debounceMs = opts.debounceMs ?? PERSIST_DEBOUNCE_MS;
  let state = loadState(content, wrapped);
  const listeners = new Set<Listener>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const write = () => {
    timer = null;
    wrapped.setItem(STORAGE_KEY, JSON.stringify(state));
  };
  const schedule = () => {
    if (debounceMs <= 0) return write();
    if (timer === null) timer = setTimeout(write, debounceMs);
  };
  // Persist immediately so a freshly created / repaired state survives a reload.
  write();

  const commit = (next: PersistedState) => {
    const prev = state;
    state = next;
    schedule();
    for (const fn of [...listeners]) fn(state, prev);
  };

  const viewedCount19 = () => state.viewedCards.filter((id) => id >= 1 && id < TOP_CARD_ID).length;

  const store: Store = {
    get: () => state,
    set(partial) {
      commit({ ...state, ...partial, version: 1 });
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    markCardViewed(id) {
      if (!Number.isInteger(id) || id < 1 || id > CARD_COUNT) return;
      if (state.viewedCards.includes(id)) return;
      commit({ ...state, viewedCards: [...state.viewedCards, id].sort((a, b) => a - b) });
    },
    unlockTop() {
      if (state.topUnlocked) return true;
      if (viewedCount19() < TOP_CARD_ID - 1) return false;
      commit({ ...state, topUnlocked: true });
      return true;
    },
    markBoxOpened(id) {
      if (state.openedBoxes.includes(id) || !content.boxes.some((b) => b.id === id)) return;
      commit({ ...state, openedBoxes: [...state.openedBoxes, id] });
    },
    setGiftMap(map) {
      if (!giftMapMatches(map, content)) return false;
      commit({ ...state, giftMap: { ...map } });
      return true;
    },
    setMuted(muted) {
      if (state.muted !== muted) commit({ ...state, muted });
    },
    setSeenHint() {
      if (!state.seenHint) commit({ ...state, seenHint: true });
    },
    reset() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      wrapped.removeItem(STORAGE_KEY);
      const prev = state;
      state = freshState(content);
      write();
      for (const fn of [...listeners]) fn(state, prev);
    },
    viewedCount19,
    isCardViewed: (id) => state.viewedCards.includes(id),
    isTopUnlocked: () => state.topUnlocked,
    isBoxOpened: (id) => state.openedBoxes.includes(id),
    allBoxesOpened: () => content.boxes.every((b) => state.openedBoxes.includes(b.id)),
    flush() {
      if (timer !== null) {
        clearTimeout(timer);
        write();
      }
    },
    get inMemory() {
      return wrapped.failed;
    },
  };
  return store;
}

/**
 * `?reset=1` (plan 09): wipe saved state, then drop the param from the URL (other params such as
 * ?debug=1 are kept). Uses history.replaceState instead of a redirect so boot continues at once.
 * Returns true if a reset happened.
 */
export function handleResetQuery(storage: StorageLike, loc: Location = window.location): boolean {
  const params = new URLSearchParams(loc.search);
  if (params.get('reset') !== '1') return false;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable: nothing to clear */
  }
  params.delete('reset');
  const q = params.toString();
  try {
    window.history.replaceState(null, '', `${loc.pathname}${q ? `?${q}` : ''}${loc.hash}`);
  } catch {
    /* ignore */
  }
  return true;
}
