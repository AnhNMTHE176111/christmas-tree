// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MusicContent } from '@/types';

/** Minimal Howl/Howler fakes: we only check what the wrapper asks Howler to do. */
const fx = vi.hoisted(() => {
  type Opts = Record<string, unknown> & {
    onload?: () => void;
    onloaderror?: (id: number, err: unknown) => void;
  };
  class FakeHowl {
    static instances: FakeHowl[] = [];
    opts: Opts;
    calls: [string, ...unknown[]][] = [];
    private nextId = 1;
    private playingIds = new Set<number>();
    constructor(opts: Opts) {
      this.opts = opts;
      FakeHowl.instances.push(this);
    }
    play(spriteOrId?: string | number) {
      this.calls.push(['play', spriteOrId]);
      const id = typeof spriteOrId === 'number' ? spriteOrId : this.nextId++;
      this.playingIds.add(id);
      return id;
    }
    pause(id?: number) {
      this.calls.push(['pause', id]);
      if (id !== undefined) this.playingIds.delete(id);
      return this;
    }
    playing(id?: number) {
      return id === undefined ? this.playingIds.size > 0 : this.playingIds.has(id);
    }
    volume(...a: unknown[]) {
      this.calls.push(['volume', ...a]);
      return this;
    }
    fade(...a: unknown[]) {
      this.calls.push(['fade', ...a]);
      return this;
    }
    rate(...a: unknown[]) {
      this.calls.push(['rate', ...a]);
      return this;
    }
    unload() {
      this.calls.push(['unload']);
    }
    lastFade() {
      return [...this.calls].reverse().find((c) => c[0] === 'fade');
    }
  }
  const sources: { started: boolean; rate: number }[] = [];
  const ctx = {
    state: 'suspended' as AudioContextState,
    sampleRate: 8000,
    destination: {},
    resume: () => {
      ctx.state = 'running';
      return Promise.resolve();
    },
    createBuffer: (_c: number, length: number) => {
      const d = new Float32Array(length);
      return { length, getChannelData: () => d };
    },
    createBufferSource: () => {
      const s = {
        buffer: null as unknown,
        playbackRate: { value: 1 },
        started: false,
        rate: 1,
        onended: null as unknown,
        connect: () => undefined,
        disconnect: () => undefined,
        start() {
          s.started = true;
          s.rate = s.playbackRate.value;
          sources.push(s);
        },
      };
      return s;
    },
    createGain: () => ({
      gain: { value: 1 },
      connect: () => undefined,
      disconnect: () => undefined,
    }),
  };
  const Howler = {
    ctx: ctx as unknown,
    masterGain: {},
    autoSuspend: true,
    muted: false,
    mute(m: boolean) {
      Howler.muted = m;
      return Howler;
    },
  };
  return { FakeHowl, Howler, ctx, sources };
});

vi.mock('howler', () => ({ Howl: fx.FakeHowl, Howler: fx.Howler }));

import {
  createAudio,
  DUCK_LEVEL,
  getAudio,
  loopRange,
  preferPlaybackSession,
  type AppAudio,
} from '@/audio/audio';

const music: MusicContent = { src: '/audio/bgm.mp3', volume: 0.5, credit: 'x' };
const bgmHowl = () => fx.FakeHowl.instances[0]!;

let audio: AppAudio | null = null;
const warn = vi.fn();
const make = (m: MusicContent = music, opts = {}) => {
  audio = createAudio(m, { warn, resolveUrl: (p) => `base${p}`, ...opts });
  return audio;
};

beforeEach(() => {
  fx.FakeHowl.instances.length = 0;
  fx.sources.length = 0;
  fx.ctx.state = 'suspended';
  fx.Howler.ctx = fx.ctx;
  fx.Howler.muted = false;
  warn.mockReset();
});
afterEach(() => {
  audio?.dispose();
  audio = null;
  vi.useRealTimers();
});

describe('audio: safety before unlock', () => {
  it('every call is a no-op before unlock()', () => {
    const a = make();
    expect(() => {
      a.playBgm();
      a.pauseBgm();
      a.sfx('tap-bell');
      a.sfx('paper-tear', 2);
      a.duck(500);
    }).not.toThrow();
    expect(bgmHowl().calls.filter((c) => c[0] === 'play')).toHaveLength(0);
    expect(fx.sources).toHaveLength(0);
    expect(a.isPlaying()).toBe(false);
    expect(a.snapshot().unlocked).toBe(false);
  });

  it('creates the BGM with Web Audio, preload and the resolved url', () => {
    make();
    const o = bgmHowl().opts;
    expect(o.html5).toBe(false);
    expect(o.src).toEqual(['base/audio/bgm.mp3']);
    expect(o.loop).toBe(true);
    expect(o.sprite).toBeUndefined();
  });

  it('uses a looping sprite when loopStart/loopEnd are set', () => {
    make({ ...music, loopStart: 2.5, loopEnd: 32 });
    const o = bgmHowl().opts;
    expect(o.loop).toBe(false);
    expect(o.sprite).toEqual({ chorus: [2500, 29500, true] });
    expect(loopRange({ loopStart: 5, loopEnd: 5 })).toBeNull();
    expect(loopRange({ loopStart: 1 })).toBeNull();
  });

  it('missing BGM file: warns once, never throws, sfx still work', async () => {
    const a = make();
    bgmHowl().opts.onloaderror?.(0, 'HTTP 404');
    bgmHowl().opts.onloaderror?.(0, 'HTTP 404');
    expect(warn).toHaveBeenCalledTimes(1);
    await a.unlock();
    a.playBgm();
    a.duck(300);
    expect(bgmHowl().calls.filter((c) => c[0] === 'play')).toHaveLength(0);
    a.sfx('gift-pop');
    expect(fx.sources).toHaveLength(1);
    expect(a.snapshot().bgmFailed).toBe(true);
  });

  it('empty music.src: warns, no Howl, no throw', async () => {
    const a = make({ ...music, src: '' });
    expect(fx.FakeHowl.instances).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(1);
    await a.unlock();
    expect(() => a.duck(100)).not.toThrow();
  });

  it('no AudioContext at all: sfx warns once and does not throw', async () => {
    fx.Howler.ctx = undefined;
    const a = make();
    await a.unlock();
    a.sfx('tap-bell');
    a.sfx('tap-bell');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('unknown sfx names are ignored with a single warning', async () => {
    const a = make();
    await a.unlock();
    a.sfx('boom' as never);
    a.sfx('boom' as never);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(fx.sources).toHaveLength(0);
  });
});

describe('audio: load()', () => {
  it('resolves on the BGM load event', async () => {
    const a = make();
    let done = false;
    const p = a.load().then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    bgmHowl().opts.onload?.();
    await p;
    expect(done).toBe(true);
    // Already loaded → resolves immediately.
    await expect(a.load()).resolves.toBeUndefined();
  });

  it('resolves (never rejects) when the BGM fails or is missing', async () => {
    const a = make();
    const p = a.load();
    bgmHowl().opts.onloaderror?.(0, 'HTTP 404');
    await expect(p).resolves.toBeUndefined();
    a.dispose();
    const b = make({ ...music, src: '' });
    await expect(b.load()).resolves.toBeUndefined();
  });
});

describe('audio: unlock + playback', () => {
  it('unlock resumes the context and fades the BGM from 0 to music.volume over 1.5 s', async () => {
    const a = make();
    await a.unlock();
    expect(fx.ctx.state).toBe('running');
    expect(fx.Howler.autoSuspend).toBe(false);
    const h = bgmHowl();
    expect(h.calls.find((c) => c[0] === 'play')).toBeDefined();
    expect(h.calls).toContainEqual(['volume', 0, 1]);
    expect(h.lastFade()).toEqual(['fade', 0, 0.5, 1500, 1]);
    expect(a.isPlaying()).toBe(true);
    // idempotent
    await a.unlock();
    expect(h.calls.filter((c) => c[0] === 'play')).toHaveLength(1);
  });

  it('switches iOS to the playback audio session so the silent switch cannot mute the music', async () => {
    const nav = { audioSession: { type: 'auto' } };
    const a = make(music, { nav });
    expect(nav.audioSession.type).toBe('auto'); // untouched until the start tap
    await a.unlock();
    expect(nav.audioSession.type).toBe('playback');
    expect(a.isPlaying()).toBe(true);
    // Browsers without the API (desktop, old iOS) still unlock normally.
    a.dispose();
    const b = make(music, { nav: {} });
    await b.unlock();
    expect(b.isPlaying()).toBe(true);
  });

  it('preferPlaybackSession reports whether the session could be set', () => {
    expect(preferPlaybackSession(null)).toBe(false);
    expect(preferPlaybackSession({})).toBe(false);
    expect(preferPlaybackSession({ audioSession: { type: 'ambient' } })).toBe(true);
    const locked = {
      audioSession: {
        get type() {
          return 'ambient';
        },
        set type(_v: string) {
          throw new Error('nope');
        },
      },
    };
    expect(preferPlaybackSession(locked)).toBe(false);
  });

  it('plays the chorus sprite when looping by sprite', async () => {
    const a = make({ ...music, loopStart: 1, loopEnd: 9 });
    await a.unlock();
    expect(bgmHowl().calls.find((c) => c[0] === 'play')).toEqual(['play', 'chorus']);
  });

  it('synth sfx respect rate and the paper-tear variant', async () => {
    const a = make();
    await a.unlock();
    a.sfx('paper-tear', 0);
    a.sfx('paper-tear', { variant: 2, rate: 1.5 });
    expect(fx.sources).toHaveLength(2);
    expect(fx.sources[1]?.rate).toBe(1.5);
    expect(a.snapshot().lastSfx).toBe('paper-tear');
    expect(a.snapshot().sfxCount).toBe(2);
  });

  it('pauseBgm / playBgm resume the same sound id', async () => {
    const a = make();
    await a.unlock();
    a.pauseBgm();
    expect(a.isPlaying()).toBe(false);
    expect(bgmHowl().calls).toContainEqual(['pause', 1]);
    a.playBgm();
    expect(
      bgmHowl()
        .calls.filter((c) => c[0] === 'play')
        .at(-1),
    ).toEqual(['play', 1]);
    expect(a.isPlaying()).toBe(true);
  });

  it('pauses when the tab is hidden and resumes when visible', async () => {
    let state: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    const a = make();
    await a.unlock();
    state = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(bgmHowl().calls.at(-1)).toEqual(['pause', 1]);
    expect(a.isPlaying()).toBe(false);
    a.sfx('tap-bell');
    expect(fx.sources).toHaveLength(0);
    state = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(a.isPlaying()).toBe(true);
    // muted: stays paused when coming back
    a.setMuted(true);
    state = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    state = 'visible';
    const plays = bgmHowl().calls.filter((c) => c[0] === 'play').length;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(bgmHowl().calls.filter((c) => c[0] === 'play').length).toBe(plays);
    expect(a.isPlaying()).toBe(false);
  });
});

describe('audio: iOS interruption', () => {
  it('retries resume() on the next touch when the context stays interrupted after returning', async () => {
    let state: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    const a = make();
    await a.unlock();
    state = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    // iOS: the context is interrupted and refuses to resume without a gesture.
    const resume = fx.ctx.resume;
    fx.ctx.state = 'interrupted' as AudioContextState;
    let calls = 0;
    fx.ctx.resume = () => {
      calls++;
      return Promise.resolve();
    };
    state = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    await Promise.resolve();
    expect(calls).toBe(1);
    fx.ctx.resume = resume; // a touch is a gesture: now it works
    document.dispatchEvent(new Event('pointerdown'));
    expect(fx.ctx.state).toBe('running');
    // one-shot
    fx.ctx.state = 'interrupted' as AudioContextState;
    let later = 0;
    fx.ctx.resume = () => {
      later++;
      return Promise.resolve();
    };
    document.dispatchEvent(new Event('pointerdown'));
    expect(later).toBe(0);
    fx.ctx.resume = resume;
    fx.ctx.state = 'running';
    a.dispose();
  });
});

describe('audio: mute semantics', () => {
  it('starts muted from options: Howler muted, unlock does not start the BGM', async () => {
    const a = make(music, { muted: true });
    expect(fx.Howler.muted).toBe(true);
    await a.unlock();
    expect(bgmHowl().calls.filter((c) => c[0] === 'play')).toHaveLength(0);
    expect(a.isPlaying()).toBe(false);
    a.sfx('tap-bell');
    expect(fx.sources).toHaveLength(0);
    // unmuting after unlock starts the music
    expect(a.toggleMuted()).toBe(false);
    expect(fx.Howler.muted).toBe(false);
    expect(a.isPlaying()).toBe(true);
    expect(bgmHowl().calls.filter((c) => c[0] === 'play')).toHaveLength(1);
  });

  it('toggleMuted flips, pauses BGM, silences sfx and notifies listeners', async () => {
    const a = make();
    const seen: boolean[] = [];
    a.onChange((s) => seen.push(s.muted));
    await a.unlock();
    expect(a.toggleMuted()).toBe(true);
    expect(a.isMuted()).toBe(true);
    expect(fx.Howler.muted).toBe(true);
    expect(bgmHowl().calls.at(-1)).toEqual(['pause', 1]);
    a.sfx('card-open');
    expect(fx.sources).toHaveLength(0);
    expect(a.toggleMuted()).toBe(false);
    a.sfx('card-open');
    expect(fx.sources).toHaveLength(1);
    expect(seen).toContain(true);
    expect(seen.at(-1)).toBe(false);
  });

  it('setMuted with the same value is a no-op', () => {
    const a = make();
    const cb = vi.fn();
    a.onChange(cb);
    a.setMuted(false);
    expect(cb).not.toHaveBeenCalled();
  });

  it('muting before unlock does not start anything', () => {
    const a = make();
    a.toggleMuted();
    a.toggleMuted();
    expect(bgmHowl().calls.filter((c) => c[0] === 'play')).toHaveLength(0);
  });
});

describe('audio: duck', () => {
  it('ducks the BGM to 0.2 and restores music.volume after ms', async () => {
    vi.useFakeTimers();
    const a = make();
    await a.unlock();
    a.duck(1000);
    expect(bgmHowl().lastFade()?.slice(1, 3)).toEqual([0.5, DUCK_LEVEL]);
    expect(a.snapshot().ducked).toBe(true);
    vi.advanceTimersByTime(999);
    expect(a.snapshot().ducked).toBe(true);
    vi.advanceTimersByTime(1);
    expect(a.snapshot().ducked).toBe(false);
    expect(bgmHowl().lastFade()?.slice(1, 3)).toEqual([DUCK_LEVEL, 0.5]);
  });

  it('overlapping ducks extend the window and restore once', async () => {
    vi.useFakeTimers();
    const a = make();
    await a.unlock();
    a.duck(500);
    vi.advanceTimersByTime(300);
    a.duck(500);
    vi.advanceTimersByTime(300);
    expect(a.snapshot().ducked).toBe(true);
    vi.advanceTimersByTime(200);
    expect(a.snapshot().ducked).toBe(false);
    const fades = bgmHowl()
      .calls.filter((c) => c[0] === 'fade')
      .map((c) => c.slice(1, 3));
    // fade-in, one duck down, one restore
    expect(fades).toEqual([
      [0, 0.5],
      [0.5, DUCK_LEVEL],
      [DUCK_LEVEL, 0.5],
    ]);
  });

  it('dispose cancels a pending restore and unloads', async () => {
    vi.useFakeTimers();
    const a = make();
    await a.unlock();
    a.duck(500);
    a.dispose();
    vi.advanceTimersByTime(1000);
    expect(bgmHowl().calls.at(-1)).toEqual(['unload']);
    expect(getAudio()).toBeNull();
    // calls after dispose are harmless
    expect(() => {
      a.sfx('tap-bell');
      a.playBgm();
      a.toggleMuted();
    }).not.toThrow();
  });
});

describe('audio: singleton', () => {
  it('creating a new instance disposes the previous one', () => {
    const first = make();
    expect(getAudio()).toBe(first);
    const second = make();
    expect(getAudio()).toBe(second);
    expect(fx.FakeHowl.instances[0]?.calls.at(-1)).toEqual(['unload']);
  });
});
