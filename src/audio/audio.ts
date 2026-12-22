/**
 * Audio (plan 08): background music + sound effects on top of Howler (Web Audio, html5: false).
 *
 * - `unlock()` must be called from the "Chạm để mở" tap handler: it resumes the AudioContext and
 *   starts the BGM at volume 0, fading up to `music.volume` over 1.5 s.
 * - Every method is a safe no-op before `unlock()`, after `dispose()`, and when files are missing
 *   (one `console.warn` per problem, never a throw).
 * - SFX play from a file when one is configured in `opts.sfxFiles`, otherwise from the Web Audio
 *   synth (`synth-sfx.ts`). Files are opt-in on purpose: probing for absent files would log 404s.
 * - Muted = everything off (BGM paused, SFX skipped, Howler master muted).
 * - BGM pauses when the tab is hidden and resumes when visible again (unless muted).
 */
import { Howl, Howler } from 'howler';
import { assetUrl } from '@/config';
import type { MusicContent } from '@/types';
import { isSfxName, normalizeSfxOptions, type SfxFn, type SfxName } from './sfx-names';
import { createSynthCache, tearPitch } from './synth-sfx';

export const BGM_FADE_IN_MS = 1500;
/** BGM fade when resuming after mute/visibility. */
export const BGM_RESUME_FADE_MS = 500;
/** BGM level while ducked (plan 08: "giảm BGM về 0.2"). */
export const DUCK_LEVEL = 0.2;
export const DUCK_FADE_MS = 150;
/** Default overall SFX level relative to the master. */
export const SFX_VOLUME = 0.8;
/** unlock() never waits longer than this for AudioContext.resume(). */
const RESUME_TIMEOUT_MS = 1000;
const BGM_SPRITE = 'chorus';

export interface AudioOptions {
  /** Initial muted state (from the store). Default false. */
  muted?: boolean;
  /** Resolves content paths ('/audio/bgm.mp3') to URLs. Default `assetUrl` (respects Vite base). */
  resolveUrl?: (path: string) => string;
  /** Optional real SFX files (paths inside public/), e.g. { 'tap-bell': '/audio/sfx/tap-bell.mp3' }. */
  sfxFiles?: Partial<Record<SfxName, string>>;
  /** Overall SFX level 0..1 (default {@link SFX_VOLUME}). */
  sfxVolume?: number;
  /** Default {@link BGM_FADE_IN_MS}. */
  fadeInMs?: number;
  /** Document whose `visibilitychange` pauses/resumes the BGM. Default `globalThis.document`; null = off. */
  doc?: Document | null;
  /** Default `console.warn`. */
  warn?: (message: string, detail?: unknown) => void;
  /** Where `audioSession` lives (Safari 16.4+). Default `globalThis.navigator`; null = skip. */
  nav?: { audioSession?: { type: string } } | null;
}

/**
 * iOS plays Web Audio in the "ambient" session, which the ring/silent switch mutes: the music worked
 * on desktop but stayed silent on the owner's iPhone (2026-12-22). The 'playback' session plays like
 * a media app, whatever the switch says. Must run before the AudioContext resumes.
 * Returns false when the browser has no `navigator.audioSession` (only iOS < 16.4 would miss it).
 */
export function preferPlaybackSession(
  nav: { audioSession?: { type: string } } | null | undefined,
): boolean {
  const session = nav?.audioSession;
  if (!session) return false;
  try {
    if (session.type !== 'playback') session.type = 'playback';
    return session.type === 'playback';
  } catch {
    return false;
  }
}

export interface AudioSnapshot {
  unlocked: boolean;
  muted: boolean;
  /** BGM intended to be audible right now (unlocked, not muted, not hidden, not failed). */
  playing: boolean;
  bgmLoaded: boolean;
  bgmFailed: boolean;
  ducked: boolean;
  /** Last SFX actually played (debug/e2e). */
  lastSfx: SfxName | null;
  sfxCount: number;
}

export interface AppAudio {
  unlock(): Promise<void>;
  playBgm(): void;
  pauseBgm(): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  /** Flips muted and returns the new value. */
  toggleMuted(): boolean;
  isPlaying(): boolean;
  isUnlocked(): boolean;
  /** Resolves once the BGM has loaded or failed (never rejects). Used by the preloader (plan 10). */
  load(): Promise<void>;
  /** Bound function: pass `audio.sfx` straight to the cards/gifts flows. */
  sfx: SfxFn;
  /** Lower the BGM to {@link DUCK_LEVEL} for `ms`, then restore it. */
  duck(ms: number): void;
  /** Called after any change of muted/playing/unlocked. Returns an unsubscribe function. */
  onChange(cb: (s: AudioSnapshot) => void): () => void;
  snapshot(): AudioSnapshot;
  dispose(): void;
}

let current: AppAudio | null = null;

/** The live instance created by {@link createAudio}, if any. */
export function getAudio(): AppAudio | null {
  return current;
}

/** Valid [start, end] loop points in seconds, or null. */
export function loopRange(
  music: Pick<MusicContent, 'loopStart' | 'loopEnd'>,
): [number, number] | null {
  const { loopStart: s, loopEnd: e } = music;
  if (s === undefined || e === undefined) return null;
  if (!Number.isFinite(s) || !Number.isFinite(e) || s < 0 || e <= s) return null;
  return [s, e];
}

/** Creates the app's audio (singleton-style: a previous instance is disposed). */
export function createAudio(music: MusicContent, opts: AudioOptions = {}): AppAudio {
  current?.dispose();

  const warnFn = opts.warn ?? ((m: string, d?: unknown) => console.warn(m, d ?? ''));
  const warned = new Set<string>();
  const warnOnce = (key: string, message: string, detail?: unknown) => {
    if (warned.has(key)) return;
    warned.add(key);
    try {
      warnFn(`[audio] ${message}`, detail);
    } catch {
      /* ignore */
    }
  };

  const resolveUrl = opts.resolveUrl ?? assetUrl;
  const sfxVolume = clamp01(opts.sfxVolume ?? SFX_VOLUME);
  const fadeInMs = Math.max(0, opts.fadeInMs ?? BGM_FADE_IN_MS);
  const targetVolume = clamp01(music.volume);
  const duckLevel = Math.min(DUCK_LEVEL, targetVolume);
  const doc = opts.doc === undefined ? (globalThis.document ?? null) : opts.doc;
  const nav =
    opts.nav === undefined
      ? ((globalThis.navigator as { audioSession?: { type: string } } | undefined) ?? null)
      : opts.nav;
  const synth = createSynthCache();

  let disposed = false;
  let unlocked = false;
  let unlockPromise: Promise<void> | null = null;
  let muted = opts.muted === true;
  let hidden = doc?.visibilityState === 'hidden';
  let wantPlaying = false;
  let bgmLoaded = false;
  let bgmFailed = false;
  let bgmId: number | null = null;
  let ducked = false;
  let duckTimer: ReturnType<typeof setTimeout> | null = null;
  let lastSfx: SfxName | null = null;
  let sfxCount = 0;
  const listeners = new Set<(s: AudioSnapshot) => void>();

  const safe = (key: string, fn: () => void) => {
    try {
      fn();
    } catch (err) {
      warnOnce(key, `${key} failed`, err);
    }
  };

  try {
    Howler.mute(muted);
  } catch (err) {
    warnOnce('howler', 'Howler unavailable', err);
  }

  // ---------- BGM ----------
  const loop = loopRange(music);
  let bgm: Howl | null = null;
  if (music.src?.trim()) {
    try {
      bgm = new Howl({
        src: [resolveUrl(music.src)],
        html5: false,
        preload: true,
        loop: !loop,
        volume: 0,
        sprite: loop
          ? { [BGM_SPRITE]: [loop[0] * 1000, (loop[1] - loop[0]) * 1000, true] }
          : undefined,
        onload: () => {
          bgmLoaded = true;
          emit();
        },
        onloaderror: (_id, err) => {
          bgmFailed = true;
          bgmId = null;
          warnOnce('bgm-load', `background music failed to load (${music.src})`, err);
          emit();
        },
      });
    } catch (err) {
      bgm = null;
      bgmFailed = true;
      warnOnce('bgm-load', 'background music could not be created', err);
    }
  } else {
    bgmFailed = true;
    warnOnce('bgm-load', 'music.src is empty: no background music');
  }

  // ---------- SFX files (opt-in) ----------
  const fileHowls = new Map<SfxName, { howl: Howl; ok: boolean }>();
  for (const [name, path] of Object.entries(opts.sfxFiles ?? {}) as [SfxName, string][]) {
    if (!isSfxName(name) || !path) continue;
    try {
      const entry = { howl: null as unknown as Howl, ok: false };
      entry.howl = new Howl({
        src: [resolveUrl(path)],
        html5: false,
        preload: true,
        onload: () => {
          entry.ok = true;
        },
        onloaderror: (_id, err) => {
          entry.ok = false;
          warnOnce(`sfx-file:${name}`, `sfx file failed to load (${path}); using synth`, err);
        },
      });
      fileHowls.set(name, entry);
    } catch (err) {
      warnOnce(`sfx-file:${name}`, `sfx file could not be created (${path}); using synth`, err);
    }
  }

  // ---------- helpers ----------
  const snapshot = (): AudioSnapshot => ({
    unlocked,
    muted,
    playing: isPlaying(),
    bgmLoaded,
    bgmFailed,
    ducked,
    lastSfx,
    sfxCount,
  });

  function isPlaying(): boolean {
    return !disposed && unlocked && !muted && !hidden && wantPlaying && !bgmFailed && bgm !== null;
  }

  function emit() {
    if (disposed) return;
    const s = snapshot();
    for (const cb of [...listeners]) {
      try {
        cb(s);
      } catch (err) {
        warnOnce('listener', 'audio listener threw', err);
      }
    }
  }

  const currentLevel = () => (ducked ? duckLevel : targetVolume);

  function startBgm(fadeMs: number) {
    if (disposed || !unlocked || muted || hidden || !bgm || bgmFailed) return;
    const howl = bgm;
    safe('bgm-play', () => {
      if (bgmId !== null && howl.playing(bgmId)) return;
      bgmId = bgmId === null ? howl.play(loop ? BGM_SPRITE : undefined) : howl.play(bgmId);
      howl.volume(0, bgmId);
      howl.fade(0, currentLevel(), fadeMs, bgmId);
    });
  }

  function stopBgmSound() {
    if (!bgm || bgmId === null) return;
    const howl = bgm;
    const id = bgmId;
    safe('bgm-pause', () => {
      howl.pause(id);
    });
  }

  function resumeContext(): Promise<void> {
    try {
      const ctx = Howler.ctx;
      if (ctx && ctx.state !== 'running' && typeof ctx.resume === 'function') {
        return ctx
          .resume()
          .catch((err: unknown) => warnOnce('resume', 'AudioContext.resume() failed', err));
      }
    } catch (err) {
      warnOnce('resume', 'AudioContext.resume() failed', err);
    }
    return Promise.resolve();
  }

  function playSynth(name: SfxName, rate: number, volume: number, variant: number) {
    const ctx = Howler.ctx;
    if (!ctx) {
      warnOnce('sfx-ctx', 'no AudioContext: sfx disabled');
      return;
    }
    if (ctx.state === 'suspended') void resumeContext();
    const buf = synth.get(ctx, name, variant);
    if (!buf) {
      warnOnce(`sfx-synth:${name}`, `could not synthesise ${name}`);
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = sfxVolume * volume;
    src.connect(gain);
    gain.connect(Howler.masterGain ?? ctx.destination);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
    };
    src.start();
  }

  // iOS can leave the AudioContext 'interrupted' / 'suspended' after the app comes back (call,
  // Siri, another app took audio) and may refuse resume() outside a user gesture: retry on the next
  // touch, which is a gesture.
  const GESTURE_EVENTS = ['pointerdown', 'touchend'] as const;
  let gestureArmed = false;
  const onGesture = () => {
    disarmGestureResume();
    if (disposed || !unlocked || muted || hidden) return;
    void resumeContext();
    if (wantPlaying) startBgm(BGM_RESUME_FADE_MS);
  };
  function armGestureResume() {
    if (!doc || gestureArmed || disposed) return;
    gestureArmed = true;
    for (const t of GESTURE_EVENTS) doc.addEventListener(t, onGesture, true);
  }
  function disarmGestureResume() {
    if (!doc || !gestureArmed) return;
    gestureArmed = false;
    for (const t of GESTURE_EVENTS) doc.removeEventListener(t, onGesture, true);
  }
  const contextRunning = () => {
    try {
      return !Howler.ctx || Howler.ctx.state === 'running';
    } catch {
      return true;
    }
  };

  const onVisibility = () => {
    if (!doc || disposed) return;
    const nowHidden = doc.visibilityState === 'hidden';
    if (nowHidden === hidden) return;
    hidden = nowHidden;
    if (hidden) {
      stopBgmSound();
    } else if (unlocked && !muted) {
      void resumeContext().then(() => {
        if (!contextRunning()) armGestureResume();
      });
      if (wantPlaying) startBgm(BGM_RESUME_FADE_MS);
    }
    emit();
  };
  doc?.addEventListener('visibilitychange', onVisibility);

  // ---------- public API ----------
  const api: AppAudio = {
    unlock() {
      if (disposed) return Promise.resolve();
      if (unlockPromise) return unlockPromise;
      unlocked = true;
      safe('howler', () => {
        // Synth SFX bypass Howler's auto-resume, so never let Howler suspend the context.
        Howler.autoSuspend = false;
      });
      // Before the context resumes: otherwise the iPhone's silent switch mutes all Web Audio.
      preferPlaybackSession(nav);
      // resume() and play() must both run synchronously inside the user gesture (iOS Safari).
      const resumed = resumeContext();
      wantPlaying = true;
      startBgm(fadeInMs);
      emit();
      unlockPromise = Promise.race([
        resumed,
        new Promise<void>((r) => setTimeout(r, RESUME_TIMEOUT_MS)),
      ]);
      return unlockPromise;
    },

    playBgm() {
      if (disposed || !unlocked) return;
      wantPlaying = true;
      startBgm(BGM_RESUME_FADE_MS);
      emit();
    },

    pauseBgm() {
      if (disposed) return;
      wantPlaying = false;
      stopBgmSound();
      emit();
    },

    setMuted(next) {
      if (disposed || next === muted) return;
      muted = next;
      safe('howler', () => {
        Howler.mute(muted);
      });
      if (muted) stopBgmSound();
      else if (wantPlaying) startBgm(BGM_RESUME_FADE_MS);
      emit();
    },

    isMuted: () => muted,

    toggleMuted() {
      api.setMuted(!muted);
      return muted;
    },

    isPlaying,
    isUnlocked: () => unlocked && !disposed,

    sfx(name, opts) {
      if (disposed || !unlocked || muted || hidden) return;
      if (!isSfxName(name)) {
        warnOnce(`sfx-name:${String(name)}`, `unknown sfx "${String(name)}"`);
        return;
      }
      const o = normalizeSfxOptions(opts);
      let rate = o.rate;
      try {
        const file = fileHowls.get(name);
        if (file?.ok) {
          if (name === 'paper-tear') rate *= tearPitch(o.variant);
          const id = file.howl.play();
          file.howl.volume(sfxVolume * o.volume, id);
          file.howl.rate(rate, id);
        } else {
          playSynth(name, rate, o.volume, o.variant);
        }
        lastSfx = name;
        sfxCount++;
      } catch (err) {
        warnOnce(`sfx:${name}`, `sfx ${name} failed`, err);
      }
    },

    duck(ms) {
      if (disposed || !unlocked || !bgm || bgmFailed || bgmId === null) return;
      const howl = bgm;
      const id = bgmId;
      if (duckTimer !== null) clearTimeout(duckTimer);
      if (!ducked) {
        ducked = true;
        safe('bgm-duck', () => {
          howl.fade(targetVolume, duckLevel, DUCK_FADE_MS, id);
        });
      }
      duckTimer = setTimeout(
        () => {
          duckTimer = null;
          ducked = false;
          if (disposed) return;
          safe('bgm-duck', () => {
            howl.fade(duckLevel, targetVolume, DUCK_FADE_MS * 2, id);
          });
          emit();
        },
        Math.max(0, ms),
      );
      emit();
    },

    load() {
      if (disposed || bgmLoaded || bgmFailed || !bgm) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const off = api.onChange((s) => {
          if (s.bgmLoaded || s.bgmFailed) {
            off();
            resolve();
          }
        });
      });
    },

    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    snapshot,

    dispose() {
      if (disposed) return;
      disposed = true;
      listeners.clear();
      if (duckTimer !== null) clearTimeout(duckTimer);
      duckTimer = null;
      doc?.removeEventListener('visibilitychange', onVisibility);
      disarmGestureResume();
      safe('unload', () => {
        bgm?.unload();
        for (const f of fileHowls.values()) f.howl.unload();
      });
      fileHowls.clear();
      synth.clear();
      bgm = null;
      bgmId = null;
      if (current === api) current = null;
    },
  };

  current = api;
  return api;
}

function clamp01(x: number): number {
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
}
