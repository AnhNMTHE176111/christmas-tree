/**
 * Synthesised fallback SFX (plan 08). Used whenever no file is configured for an effect.
 *
 * Every effect is described by a declarative {@link SynthRecipe} (voices + envelopes + filters) and
 * rendered sample-by-sample in plain JS ({@link renderRecipe}) into a Float32Array. All the maths is
 * pure and unit-testable without Web Audio; only {@link createSynthCache} touches an AudioContext, to
 * copy the samples into an AudioBuffer once per (name, variant). Renders are tiny (< 1.5 s mono), so
 * this costs a few ms the first time an effect plays.
 */
import { SFX_NAMES, type SfxName } from './sfx-names';

export type Wave = 'sine' | 'triangle' | 'square' | 'saw' | 'noise';
export type FilterType = 'lowpass' | 'highpass' | 'bandpass';

/** Hz, or a [from, to] exponential sweep over the voice duration. */
export type FreqSpec = number | readonly [number, number];

export interface Envelope {
  /** Linear fade-in, seconds. */
  attack: number;
  /** Full level after the attack, seconds (default 0). */
  hold?: number;
  /** Exponential decay time constant (tau), seconds. Infinity = sustain. */
  decay: number;
  /** Linear fade-out over the last `release` seconds of the voice so it always ends at 0. */
  release?: number;
  /** Sawtooth amplitude gate ("crackle"), e.g. for paper tearing. */
  saw?: { period: number; depth: number };
}

export interface Voice {
  wave: Wave;
  /** Start time, seconds from the start of the effect. */
  start: number;
  dur: number;
  /** Ignored for noise. */
  freq?: FreqSpec;
  gain: number;
  env: Envelope;
  filter?: { type: FilterType; freq: FreqSpec; q?: number };
}

export interface SynthRecipe {
  voices: Voice[];
  /** Fake reverb: single feedback delay line. */
  echo?: { delay: number; feedback: number; mix: number; tail: number };
  /** Final peak level 0..1 (the mix is peak-normalised to this). */
  level: number;
}

// ---------------- Pure helpers ----------------

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'C5' → 523.25 Hz, 'F#4' → 369.99 Hz. */
export function noteHz(note: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(note);
  if (!m) throw new Error(`bad note ${note}`);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const midi = (Number(m[3]) + 1) * 12 + (NOTE_INDEX[m[1] ?? 'A'] ?? 9) + acc;
  return midiToHz(midi);
}

/** Frequency at time `t` (s) into a voice of length `dur`: constant or an exponential sweep. */
export function freqAt(spec: FreqSpec, t: number, dur: number): number {
  if (typeof spec === 'number') return spec;
  const [f0, f1] = spec;
  const k = dur > 0 ? Math.min(1, Math.max(0, t / dur)) : 1;
  return f0 * Math.pow(f1 / f0, k);
}

/** 1 at the start of each period falling linearly to 1 - depth (a sawtooth). */
export function sawGate(t: number, period: number, depth: number): number {
  if (period <= 0) return 1;
  const phase = (t / period) % 1;
  return 1 - depth * phase;
}

/** Amplitude envelope (0..1) at time `t` (s) into a voice of length `dur`. */
export function envelopeAt(env: Envelope, t: number, dur: number): number {
  if (t < 0 || t >= dur) return 0;
  const attack = Math.max(0, env.attack);
  const hold = env.hold ?? 0;
  const a = attack > 0 && t < attack ? t / attack : 1;
  const sinceDecay = t - attack - hold;
  const d = sinceDecay <= 0 || !Number.isFinite(env.decay) ? 1 : Math.exp(-sinceDecay / env.decay);
  const release = env.release ?? 0;
  const r = release > 0 ? Math.min(1, (dur - t) / release) : 1;
  const g = env.saw ? sawGate(t, env.saw.period, env.saw.depth) : 1;
  return a * d * r * g;
}

/** One sample of a periodic waveform at `phase` (cycles, any real). */
export function oscSample(wave: Exclude<Wave, 'noise'>, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case 'sine':
      return Math.sin(2 * Math.PI * p);
    case 'square':
      return p < 0.5 ? 1 : -1;
    case 'saw':
      return 2 * p - 1;
    case 'triangle':
      return p < 0.5 ? 4 * p - 1 : 3 - 4 * p;
  }
}

export interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

/** RBJ cookbook biquad, normalised by a0. Bandpass has 0 dB peak gain. */
export function biquadCoeffs(
  type: FilterType,
  freq: number,
  q: number,
  sampleRate: number,
): BiquadCoeffs {
  const f = Math.min(Math.max(freq, 10), sampleRate * 0.49);
  const w0 = (2 * Math.PI * f) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * Math.max(q, 0.0001));
  let b0: number, b1: number, b2: number;
  if (type === 'lowpass') {
    b0 = (1 - cos) / 2;
    b1 = 1 - cos;
    b2 = (1 - cos) / 2;
  } else if (type === 'highpass') {
    b0 = (1 + cos) / 2;
    b1 = -(1 + cos);
    b2 = (1 + cos) / 2;
  } else {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }
  const a0 = 1 + alpha;
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
}

/** Deterministic PRNG (mulberry32) so renders are reproducible in tests. */
export function makeNoise(seed = 0x9e3779b9): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** Total length (s) of a recipe, including the echo tail. */
export function recipeDuration(r: SynthRecipe): number {
  let end = 0;
  for (const v of r.voices) end = Math.max(end, v.start + v.dur);
  return end + (r.echo?.tail ?? 0);
}

/** Pitch multiplier for the 3 tear steps (plan 08: "pitch theo step"). */
export const TEAR_PITCH = [1, 1.15, 1.32] as const;

/** Clamps a tear step to 0..2. */
export function tearStep(variant: number): 0 | 1 | 2 {
  const v = Number.isFinite(variant) ? Math.floor(variant) : 0;
  return Math.min(TEAR_PITCH.length - 1, Math.max(0, v)) as 0 | 1 | 2;
}

/** Pitch multiplier for a tear step. */
export function tearPitch(variant: number): number {
  return TEAR_PITCH[tearStep(variant)];
}

function arpeggio(
  notes: string[],
  start: number,
  step: number,
  noteDur: number,
  gain: number,
  tau: number,
): Voice[] {
  const out: Voice[] = [];
  notes.forEach((n, i) => {
    const f = noteHz(n);
    const s = start + i * step;
    out.push({
      wave: 'sine',
      start: s,
      dur: noteDur,
      freq: f,
      gain,
      env: { attack: 0.004, decay: tau, release: 0.03 },
    });
    out.push({
      wave: 'sine',
      start: s,
      dur: noteDur,
      freq: f * 2,
      gain: gain * 0.3,
      env: { attack: 0.002, decay: tau * 0.5, release: 0.03 },
    });
  });
  return out;
}

/** The recipe for one effect (plan 08 sound list). `variant` only matters for 'paper-tear'. */
export function getRecipe(name: SfxName, variant = 0): SynthRecipe {
  switch (name) {
    case 'tap-bell':
      // sine 880 + 1760 Hz, decay ~0.4 s
      return {
        level: 0.5,
        voices: [
          {
            wave: 'sine',
            start: 0,
            dur: 0.45,
            freq: 880,
            gain: 0.6,
            env: { attack: 0.003, decay: 0.12, release: 0.05 },
          },
          {
            wave: 'sine',
            start: 0,
            dur: 0.45,
            freq: 1760,
            gain: 0.3,
            env: { attack: 0.002, decay: 0.07, release: 0.05 },
          },
          {
            wave: 'sine',
            start: 0,
            dur: 0.3,
            freq: 2640,
            gain: 0.08,
            env: { attack: 0.002, decay: 0.04, release: 0.03 },
          },
        ],
      };
    case 'card-open':
      // 80 ms high-passed noise burst + soft bell
      return {
        level: 0.45,
        voices: [
          {
            wave: 'noise',
            start: 0,
            dur: 0.08,
            gain: 0.5,
            env: { attack: 0.002, decay: 0.025, release: 0.01 },
            filter: { type: 'highpass', freq: 2500, q: 0.7 },
          },
          {
            wave: 'sine',
            start: 0.04,
            dur: 0.45,
            freq: noteHz('E6'),
            gain: 0.35,
            env: { attack: 0.003, decay: 0.1, release: 0.05 },
          },
          {
            wave: 'sine',
            start: 0.04,
            dur: 0.3,
            freq: noteHz('E7'),
            gain: 0.1,
            env: { attack: 0.002, decay: 0.05, release: 0.03 },
          },
        ],
      };
    case 'paper-tear': {
      // 220 ms white noise, bandpass sweeping 1.2→3 kHz, sawtooth crackle envelope, pitch per step
      const p = tearPitch(variant);
      return {
        level: 0.55,
        voices: [
          {
            wave: 'noise',
            start: 0,
            dur: 0.22,
            gain: 1,
            env: {
              attack: 0.006,
              hold: 0.04,
              decay: 0.09,
              release: 0.02,
              saw: { period: 0.026 / p, depth: 0.75 },
            },
            filter: { type: 'bandpass', freq: [1200 * p, 3000 * p], q: 1.1 },
          },
        ],
      };
    }
    case 'gift-pop':
      // sine sweep 300→900 Hz in 120 ms + C5 E5 G5 arpeggio over ~0.5 s
      return {
        level: 0.55,
        voices: [
          {
            wave: 'sine',
            start: 0,
            dur: 0.12,
            freq: [300, 900],
            gain: 0.7,
            env: { attack: 0.002, decay: 0.06, release: 0.02 },
          },
          ...arpeggio(['C5', 'E5', 'G5'], 0.12, 0.11, 0.32, 0.4, 0.12),
        ],
      };
    case 'star-shine':
      // 5 rising notes C5–G6 with a feedback-delay "reverb"
      return {
        level: 0.5,
        echo: { delay: 0.16, feedback: 0.3, mix: 0.4, tail: 0.5 },
        voices: arpeggio(['C5', 'E5', 'G5', 'C6', 'G6'], 0, 0.09, 0.5, 0.4, 0.16),
      };
    case 'wrong-swipe':
      // square 180 Hz, 90 ms, twice
      return {
        level: 0.32,
        voices: [0, 0.13].map((start) => ({
          wave: 'square' as const,
          start,
          dur: 0.09,
          freq: 180,
          gain: 0.5,
          env: { attack: 0.003, decay: Infinity, release: 0.015 },
          filter: { type: 'lowpass' as const, freq: 1800, q: 0.7 },
        })),
      };
    case 'jumpscare':
      // noise + sawtooth ~90 Hz for 0.8 s, volume 0.6
      return {
        level: 0.6,
        voices: [
          {
            wave: 'noise',
            start: 0,
            dur: 0.8,
            gain: 0.55,
            env: { attack: 0.01, hold: 0.15, decay: 0.3, release: 0.08 },
            filter: { type: 'lowpass', freq: [4000, 900], q: 0.8 },
          },
          {
            wave: 'saw',
            start: 0,
            dur: 0.8,
            freq: [110, 70],
            gain: 0.6,
            env: { attack: 0.01, hold: 0.2, decay: 0.35, release: 0.08 },
          },
          {
            wave: 'saw',
            start: 0,
            dur: 0.8,
            freq: [92, 60],
            gain: 0.4,
            env: { attack: 0.01, hold: 0.2, decay: 0.35, release: 0.08 },
          },
        ],
      };
    case 'reveal-legendary':
      // Gacha "legendary pull" (Jungkook reveal): 0.55 s rising shimmer (noise + sine riser) that
      // lands on the burst with a whoosh, a bright E-major chime and a sparkling arpeggio on top.
      return {
        level: 0.55,
        echo: { delay: 0.14, feedback: 0.32, mix: 0.35, tail: 0.35 },
        voices: [
          {
            wave: 'noise',
            start: 0,
            dur: 0.56,
            gain: 0.35,
            env: { attack: 0.5, decay: Infinity, release: 0.04 },
            filter: { type: 'bandpass', freq: [700, 7000], q: 1.6 },
          },
          {
            wave: 'sine',
            start: 0,
            dur: 0.56,
            freq: [330, 1320],
            gain: 0.22,
            env: { attack: 0.45, decay: Infinity, release: 0.04 },
          },
          {
            wave: 'noise',
            start: 0.55,
            dur: 0.4,
            gain: 0.4,
            env: { attack: 0.004, decay: 0.12, release: 0.05 },
            filter: { type: 'lowpass', freq: [9000, 1200], q: 0.7 },
          },
          ...['E5', 'G#5', 'B5', 'E6'].map((n) => ({
            wave: 'sine' as const,
            start: 0.55,
            dur: 1.0,
            freq: noteHz(n),
            gain: 0.3,
            env: { attack: 0.004, decay: 0.32, release: 0.08 },
          })),
          ...arpeggio(['B6', 'E7', 'G#7', 'B7'], 0.62, 0.055, 0.4, 0.16, 0.1),
        ],
      };
  }
}

/** Every SfxName with its recipe; used by tests to prove coverage. */
export function allRecipes(): Record<SfxName, SynthRecipe> {
  return Object.fromEntries(SFX_NAMES.map((n) => [n, getRecipe(n)])) as Record<
    SfxName,
    SynthRecipe
  >;
}

/** Filter coefficients are refreshed every N samples while sweeping (cheap and inaudible). */
const FILTER_BLOCK = 32;

/** Renders a recipe to mono samples. Pure: same input → same output. Peak = recipe.level. */
export function renderRecipe(recipe: SynthRecipe, sampleRate: number, seed?: number): Float32Array {
  const length = Math.max(1, Math.round(recipeDuration(recipe) * sampleRate));
  const out = new Float32Array(length);
  const noise = makeNoise(seed);

  for (const v of recipe.voices) {
    const startIdx = Math.round(v.start * sampleRate);
    const n = Math.min(length - startIdx, Math.round(v.dur * sampleRate));
    let phase = 0;
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0;
    let c: BiquadCoeffs | null = null;
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      let s: number;
      if (v.wave === 'noise') {
        s = noise();
      } else {
        s = oscSample(v.wave, phase);
        phase += freqAt(v.freq ?? 440, t, v.dur) / sampleRate;
      }
      if (v.filter) {
        if (i % FILTER_BLOCK === 0) {
          c = biquadCoeffs(
            v.filter.type,
            freqAt(v.filter.freq, t, v.dur),
            v.filter.q ?? 0.707,
            sampleRate,
          );
        }
        const k = c as BiquadCoeffs;
        const y = k.b0 * s + k.b1 * x1 + k.b2 * x2 - k.a1 * y1 - k.a2 * y2;
        x2 = x1;
        x1 = s;
        y2 = y1;
        y1 = y;
        s = y;
      }
      out[startIdx + i]! += s * v.gain * envelopeAt(v.env, t, v.dur);
    }
  }

  if (recipe.echo) {
    const { delay, feedback, mix } = recipe.echo;
    const d = Math.max(1, Math.round(delay * sampleRate));
    const line = new Float32Array(d);
    for (let i = 0; i < length; i++) {
      const idx = i % d;
      const delayed = line[idx]!;
      const dry = out[i]!;
      line[idx] = dry + delayed * feedback;
      out[i] = dry + delayed * mix;
    }
  }

  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(out[i]!));
  if (peak > 0) {
    const k = recipe.level / peak;
    for (let i = 0; i < length; i++) out[i]! *= k;
  }
  return out;
}

// ---------------- Web Audio glue ----------------

export interface SynthCache {
  /** Rendered buffer for (name, variant), created on first use; null if the context cannot create buffers. */
  get(ctx: BaseAudioContext, name: SfxName, variant?: number): AudioBuffer | null;
  clear(): void;
  readonly size: number;
}

export function synthKey(name: SfxName, variant = 0): string {
  return name === 'paper-tear' ? `${name}#${tearStep(variant)}` : name;
}

export function createSynthCache(): SynthCache {
  const cache = new Map<string, AudioBuffer>();
  return {
    get(ctx, name, variant = 0) {
      const key = synthKey(name, variant);
      const hit = cache.get(key);
      if (hit) return hit;
      try {
        const samples = renderRecipe(getRecipe(name, variant), ctx.sampleRate);
        const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buf.getChannelData(0).set(samples);
        cache.set(key, buf);
        return buf;
      } catch {
        return null;
      }
    },
    clear() {
      cache.clear();
    },
    get size() {
      return cache.size;
    },
  };
}
