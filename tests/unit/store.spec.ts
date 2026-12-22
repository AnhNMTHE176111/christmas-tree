// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { content } from '@/content';
import {
  createStore,
  giftMapMatches,
  handleResetQuery,
  makeGiftMap,
  parseState,
  safeStorage,
  STORAGE_KEY,
  type StorageLike,
} from '@/state/store';
import type { Content } from '@/types';

class FakeStorage implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

const throwing: StorageLike = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

const saved = (s: FakeStorage) => JSON.parse(s.getItem(STORAGE_KEY) ?? 'null');

afterEach(() => vi.restoreAllMocks());

describe('store: load & persist', () => {
  it('creates a fresh, valid state on first load and persists it', () => {
    const storage = new FakeStorage();
    const store = createStore(content, { storage, debounceMs: 0 });
    const s = store.get();
    expect(s.version).toBe(1);
    expect(Number.isInteger(s.seed)).toBe(true);
    expect(s.viewedCards).toEqual([]);
    expect(s.topUnlocked).toBe(false);
    expect(giftMapMatches(s.giftMap, content)).toBe(true);
    expect(s.muted).toBe(false);
    expect(s.seenHint).toBe(false);
    expect(Date.parse(s.firstVisitAt)).not.toBeNaN();
    expect(saved(storage)).toEqual(s);
  });

  it('reload keeps viewed cards, unlocked star, opened boxes, giftMap, muted, seed', () => {
    const storage = new FakeStorage();
    const a = createStore(content, { storage, debounceMs: 0 });
    for (let id = 1; id <= 6; id++) a.markCardViewed(id);
    expect(a.unlockTop()).toBe(true);
    a.markBoxOpened('box2');
    a.setMuted(true);
    a.setSeenHint();
    const b = createStore(content, { storage, debounceMs: 0 });
    expect(b.get()).toEqual(a.get());
    expect(b.isTopUnlocked()).toBe(true);
    expect(b.isBoxOpened('box2')).toBe(true);
  });

  it('debounces writes (50 ms) and flush() writes immediately', () => {
    vi.useFakeTimers();
    try {
      const storage = new FakeStorage();
      const store = createStore(content, { storage });
      store.markCardViewed(3);
      expect(saved(storage).viewedCards).toEqual([]);
      vi.advanceTimersByTime(60);
      expect(saved(storage).viewedCards).toEqual([3]);
      store.markCardViewed(4);
      store.flush();
      expect(saved(storage).viewedCards).toEqual([3, 4]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('store: actions & derived', () => {
  it('markCardViewed is idempotent and ignores invalid ids', () => {
    const store = createStore(content, { storage: new FakeStorage(), debounceMs: 0 });
    const fn = vi.fn();
    store.subscribe(fn);
    store.markCardViewed(2);
    store.markCardViewed(2);
    store.markCardViewed(0);
    store.markCardViewed(8);
    store.markCardViewed(1.5);
    expect(store.get().viewedCards).toEqual([2]);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(store.isCardViewed(2)).toBe(true);
  });

  it('viewedCount19 ignores the top card (7)', () => {
    const store = createStore(content, { storage: new FakeStorage(), debounceMs: 0 });
    store.markCardViewed(7);
    store.markCardViewed(5);
    expect(store.viewedCount19()).toBe(1);
  });

  it('unlockTop only succeeds once all of 1..6 are viewed', () => {
    const store = createStore(content, { storage: new FakeStorage(), debounceMs: 0 });
    for (let id = 1; id <= 5; id++) store.markCardViewed(id);
    expect(store.unlockTop()).toBe(false);
    expect(store.isTopUnlocked()).toBe(false);
    store.markCardViewed(6);
    expect(store.unlockTop()).toBe(true);
    expect(store.isTopUnlocked()).toBe(true);
  });

  it('markBoxOpened is idempotent, ignores unknown boxes, allBoxesOpened', () => {
    const store = createStore(content, { storage: new FakeStorage(), debounceMs: 0 });
    store.markBoxOpened('box1');
    store.markBoxOpened('box1');
    store.markBoxOpened('nope');
    expect(store.get().openedBoxes).toEqual(['box1']);
    expect(store.allBoxesOpened()).toBe(false);
    for (const b of content.boxes) store.markBoxOpened(b.id);
    expect(store.allBoxesOpened()).toBe(true);
  });

  it('setGiftMap accepts a valid permutation (persisted) and rejects invalid maps', () => {
    const storage = new FakeStorage();
    const store = createStore(content, { storage, debounceMs: 0 });
    const fixed = {
      box1: 'jumpscare',
      box2: 'bts-tickets',
      box3: 'toy',
      box4: 'jungkook',
      box5: 'chicken-feet',
    } as const;
    expect(store.setGiftMap({ ...fixed })).toBe(true);
    expect(store.get().giftMap).toEqual(fixed);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).giftMap).toEqual(fixed);
    // Duplicate kind, missing box, unknown box → rejected, state unchanged.
    expect(store.setGiftMap({ ...fixed, box2: 'toy' })).toBe(false);
    const missing: Record<string, string> = { ...fixed };
    delete missing.box5;
    expect(store.setGiftMap(missing as never)).toBe(false);
    expect(store.setGiftMap({ ...fixed, box9: 'toy' } as never)).toBe(false);
    expect(store.get().giftMap).toEqual(fixed);
    // Survives a reload.
    expect(createStore(content, { storage }).get().giftMap).toEqual(fixed);
  });

  it('set() merges and notifies subscribers with prev state; unsubscribe works', () => {
    const store = createStore(content, { storage: new FakeStorage(), debounceMs: 0 });
    const calls: Array<[boolean, boolean]> = [];
    const off = store.subscribe((s, prev) => calls.push([s.muted, prev.muted]));
    store.set({ muted: true });
    off();
    store.set({ muted: false });
    expect(calls).toEqual([[true, false]]);
  });

  it('reset() clears progress and picks a new seed', () => {
    const storage = new FakeStorage();
    const store = createStore(content, { storage, debounceMs: 0 });
    const seed = store.get().seed;
    store.markCardViewed(1);
    store.markBoxOpened('box1');
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((a) => {
      (a as unknown as Uint32Array)[0] = (seed + 1) >>> 0;
      return a;
    });
    store.reset();
    expect(store.get().viewedCards).toEqual([]);
    expect(store.get().openedBoxes).toEqual([]);
    expect(store.get().seed).toBe((seed + 1) >>> 0);
    expect(saved(storage).viewedCards).toEqual([]);
  });
});

describe('store: robustness', () => {
  it('garbage in localStorage → fresh state, no throw', () => {
    const storage = new FakeStorage();
    storage.setItem(STORAGE_KEY, '{{not json');
    const store = createStore(content, { storage, debounceMs: 0 });
    expect(store.get().viewedCards).toEqual([]);
    expect(saved(storage).version).toBe(1);
  });

  it('wrong version or non-object → fresh state', () => {
    expect(parseState('{"version":2,"viewedCards":[1]}', content).viewedCards).toEqual([]);
    expect(parseState('[1,2,3]', content).version).toBe(1);
    expect(parseState('null', content).viewedCards).toEqual([]);
  });

  it('repairs bad fields individually', () => {
    const s = parseState(
      JSON.stringify({
        version: 1,
        seed: 42,
        viewedCards: [3, 3, 'x', 99, 1],
        topUnlocked: true, // not earned → dropped
        giftMap: makeGiftMap(content, 42),
        openedBoxes: ['box1', 'ghost', 5],
        muted: 'yes',
        seenHint: true,
        firstVisitAt: 'not a date',
      }),
      content,
    );
    expect(s.seed).toBe(42);
    expect(s.viewedCards).toEqual([1, 3]);
    expect(s.topUnlocked).toBe(false);
    expect(s.openedBoxes).toEqual(['box1']);
    expect(s.muted).toBe(false);
    expect(s.seenHint).toBe(true);
    expect(Date.parse(s.firstVisitAt)).not.toBeNaN();
  });

  it('regenerates giftMap (keeping other fields) when the gift list changes', () => {
    const storage = new FakeStorage();
    const a = createStore(content, { storage, debounceMs: 0 });
    a.markCardViewed(4);
    a.markBoxOpened('box3');
    const changed: Content = structuredClone(content);
    changed.gifts[4]!.kind = 'toy-2' as never; // a different kind set
    changed.gifts[2]!.kind = 'surprise' as never;
    const b = createStore(changed, { storage, debounceMs: 0 });
    expect(giftMapMatches(b.get().giftMap, changed)).toBe(true);
    expect(Object.values(b.get().giftMap)).toContain('surprise');
    expect(b.get().viewedCards).toEqual([4]);
    expect(b.get().openedBoxes).toEqual(['box3']);
    expect(b.get().seed).toBe(a.get().seed);
  });

  it('giftMap is a deterministic permutation per seed', () => {
    const m = makeGiftMap(content, 7);
    expect(makeGiftMap(content, 7)).toEqual(m);
    expect(Object.keys(m).sort()).toEqual(content.boxes.map((b) => b.id).sort());
    expect(Object.values(m).sort()).toEqual(content.gifts.map((g) => g.kind).sort());
    expect(giftMapMatches({ ...m, box1: m.box2 }, content)).toBe(false);
    expect(giftMapMatches(null, content)).toBe(false);
  });

  it('throwing localStorage → in-memory fallback, warns once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const store = createStore(content, { storage: throwing, debounceMs: 0 });
    expect(store.inMemory).toBe(true);
    store.markCardViewed(1);
    store.setMuted(true);
    expect(store.get().viewedCards).toEqual([1]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('safeStorage switches to memory when a later call throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let broken = false;
    const flaky: StorageLike = {
      getItem: () => null,
      setItem: () => {
        if (broken) throw new Error('quota');
      },
      removeItem: () => {},
    };
    const s = safeStorage(() => flaky);
    expect(s.failed).toBe(false);
    broken = true;
    s.setItem('k', 'v');
    expect(s.failed).toBe(true);
    expect(s.getItem('k')).toBe('v');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('handleResetQuery', () => {
  it('clears the saved state and strips ?reset=1 but keeps other params', () => {
    const storage = new FakeStorage();
    storage.setItem(STORAGE_KEY, '{"version":1}');
    window.history.replaceState(null, '', '/?debug=1&reset=1#x');
    expect(handleResetQuery(storage)).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(window.location.search).toBe('?debug=1');
    expect(window.location.hash).toBe('#x');
  });

  it('does nothing without the param', () => {
    const storage = new FakeStorage();
    storage.setItem(STORAGE_KEY, 'keep');
    window.history.replaceState(null, '', '/?debug=1');
    expect(handleResetQuery(storage)).toBe(false);
    expect(storage.getItem(STORAGE_KEY)).toBe('keep');
  });
});
