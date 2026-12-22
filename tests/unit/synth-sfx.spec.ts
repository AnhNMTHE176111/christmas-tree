import { describe, expect, it } from 'vitest';
import { isSfxName, normalizeSfxOptions, SFX_NAMES, type SfxName } from '@/audio/sfx-names';
import {
  allRecipes,
  biquadCoeffs,
  createSynthCache,
  envelopeAt,
  freqAt,
  getRecipe,
  makeNoise,
  midiToHz,
  noteHz,
  oscSample,
  recipeDuration,
  renderRecipe,
  sawGate,
  synthKey,
  tearPitch,
  tearStep,
} from '@/audio/synth-sfx';

const SR = 8000; // low rate keeps the tests fast; the maths is rate-independent

describe('sfx names', () => {
  it('covers every hook used by cards and gifts', () => {
    const used: SfxName[] = [
      'tap-bell',
      'card-open',
      'star-shine',
      'wrong-swipe',
      'paper-tear',
      'gift-pop',
      'jumpscare',
      'reveal-legendary',
    ];
    expect([...SFX_NAMES].sort()).toEqual([...used].sort());
    expect(isSfxName('tap-bell')).toBe(true);
    expect(isSfxName('nope')).toBe(false);
  });

  it('normalises options (number = variant)', () => {
    expect(normalizeSfxOptions()).toEqual({ rate: 1, volume: 1, variant: 0 });
    expect(normalizeSfxOptions(2)).toEqual({ rate: 1, volume: 1, variant: 2 });
    expect(normalizeSfxOptions({ rate: 1.5, volume: 3, variant: -1 })).toEqual({
      rate: 1.5,
      volume: 1,
      variant: 0,
    });
    expect(normalizeSfxOptions({ rate: 0, volume: NaN })).toEqual({
      rate: 1,
      volume: 1,
      variant: 0,
    });
  });

  it('has a non-empty synth recipe for every SfxName', () => {
    const recipes = allRecipes();
    for (const name of SFX_NAMES) {
      const r = recipes[name];
      expect(r.voices.length, name).toBeGreaterThan(0);
      expect(r.level, name).toBeGreaterThan(0);
      expect(r.level, name).toBeLessThanOrEqual(1);
      expect(recipeDuration(r), name).toBeGreaterThan(0.05);
      expect(recipeDuration(r), name).toBeLessThan(2);
    }
  });
});

describe('synth maths (pure)', () => {
  it('converts notes to Hz', () => {
    expect(midiToHz(69)).toBeCloseTo(440, 6);
    expect(noteHz('A4')).toBeCloseTo(440, 6);
    expect(noteHz('C5')).toBeCloseTo(523.25, 1);
    expect(noteHz('G6')).toBeCloseTo(1567.98, 1);
    expect(noteHz('F#4')).toBeCloseTo(369.99, 1);
    expect(() => noteHz('H2')).toThrow();
  });

  it('sweeps frequency exponentially between the endpoints', () => {
    expect(freqAt(880, 0.3, 1)).toBe(880);
    expect(freqAt([300, 900], 0, 0.12)).toBeCloseTo(300, 6);
    expect(freqAt([300, 900], 0.12, 0.12)).toBeCloseTo(900, 6);
    // geometric mean at the midpoint
    expect(freqAt([300, 900], 0.06, 0.12)).toBeCloseTo(Math.sqrt(300 * 900), 6);
    // clamped outside the voice
    expect(freqAt([300, 900], 5, 0.12)).toBeCloseTo(900, 6);
  });

  it('shapes the amplitude envelope (attack, decay, release, bounds)', () => {
    const env = { attack: 0.01, decay: 0.1, release: 0.05 };
    expect(envelopeAt(env, -0.001, 0.5)).toBe(0);
    expect(envelopeAt(env, 0.5, 0.5)).toBe(0);
    expect(envelopeAt(env, 0, 0.5)).toBe(0);
    expect(envelopeAt(env, 0.005, 0.5)).toBeCloseTo(0.5, 6);
    expect(envelopeAt(env, 0.01, 0.5)).toBeCloseTo(1, 6);
    expect(envelopeAt(env, 0.11, 0.5)).toBeCloseTo(Math.exp(-1), 6);
    // release forces the tail to 0
    expect(envelopeAt({ attack: 0, decay: Infinity, release: 0.1 }, 0.45, 0.5)).toBeCloseTo(0.5, 6);
    expect(envelopeAt({ attack: 0, decay: Infinity, release: 0.1 }, 0.4999, 0.5)).toBeLessThan(
      0.01,
    );
    // hold keeps full level before decaying
    expect(envelopeAt({ attack: 0, hold: 0.2, decay: 0.1 }, 0.15, 1)).toBe(1);
    // monotonic decay after the attack
    let prev = Infinity;
    for (let t = 0.01; t < 0.45; t += 0.01) {
      const v = envelopeAt(env, t, 0.5);
      expect(v).toBeLessThanOrEqual(prev + 1e-9);
      expect(v).toBeGreaterThanOrEqual(0);
      prev = v;
    }
  });

  it('applies the sawtooth crackle gate', () => {
    expect(sawGate(0, 0.02, 0.75)).toBe(1);
    expect(sawGate(0.01, 0.02, 0.75)).toBeCloseTo(0.625, 6);
    expect(sawGate(0.0199, 0.02, 0.75)).toBeCloseTo(0.25, 2);
    expect(sawGate(0.02, 0.02, 0.75)).toBeCloseTo(1, 6);
    expect(sawGate(1, 0, 1)).toBe(1);
  });

  it('generates bounded periodic waveforms', () => {
    for (const w of ['sine', 'triangle', 'square', 'saw'] as const) {
      for (let p = -1; p < 2; p += 0.05) {
        const v = oscSample(w, p);
        expect(Math.abs(v)).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
    expect(oscSample('sine', 0.25)).toBeCloseTo(1, 6);
    expect(oscSample('square', 0.75)).toBe(-1);
  });

  it('computes biquad coefficients with the right DC behaviour', () => {
    const dc = (c: ReturnType<typeof biquadCoeffs>) => (c.b0 + c.b1 + c.b2) / (1 + c.a1 + c.a2);
    expect(dc(biquadCoeffs('lowpass', 1000, 0.707, 44100))).toBeCloseTo(1, 6);
    expect(dc(biquadCoeffs('highpass', 1000, 0.707, 44100))).toBeCloseTo(0, 6);
    expect(dc(biquadCoeffs('bandpass', 1000, 1, 44100))).toBeCloseTo(0, 6);
    // clamps above Nyquist without producing NaN
    const c = biquadCoeffs('lowpass', 1e6, 0.7, 8000);
    expect(Object.values(c).every(Number.isFinite)).toBe(true);
  });

  it('produces deterministic noise in [-1, 1)', () => {
    const a = makeNoise(42);
    const b = makeNoise(42);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(-1);
      expect(x).toBeLessThan(1);
    }
  });

  it('pitches the 3 paper-tear steps upwards and clamps the variant', () => {
    expect(tearStep(-3)).toBe(0);
    expect(tearStep(7)).toBe(2);
    expect(tearPitch(0)).toBeLessThan(tearPitch(1));
    expect(tearPitch(1)).toBeLessThan(tearPitch(2));
    const f = (v: number) => {
      const filt = getRecipe('paper-tear', v).voices[0]?.filter;
      return Array.isArray(filt?.freq) ? (filt.freq as [number, number])[0] : 0;
    };
    expect(f(0)).toBe(1200);
    expect(f(1)).toBeGreaterThan(f(0));
    expect(f(2)).toBeGreaterThan(f(1));
    expect(synthKey('paper-tear', 9)).toBe('paper-tear#2');
    expect(synthKey('tap-bell', 2)).toBe('tap-bell');
  });

  it('follows the plan 08 sound list', () => {
    const bell = getRecipe('tap-bell').voices.map((v) => v.freq);
    expect(bell).toContain(880);
    expect(bell).toContain(1760);
    const wrong = getRecipe('wrong-swipe').voices;
    expect(wrong).toHaveLength(2);
    expect(wrong.every((v) => v.wave === 'square' && v.freq === 180 && v.dur === 0.09)).toBe(true);
    expect(getRecipe('gift-pop').voices[0]?.freq).toEqual([300, 900]);
    expect(getRecipe('star-shine').echo?.feedback).toBe(0.3);
    expect(getRecipe('jumpscare').level).toBe(0.6);
  });
});

describe('renderRecipe', () => {
  it.each(SFX_NAMES)('renders %s with the expected length, peak and no NaN', (name) => {
    const r = getRecipe(name);
    const out = renderRecipe(r, SR, 1);
    expect(out.length).toBe(Math.round(recipeDuration(r) * SR));
    let peak = 0;
    let energy = 0;
    for (const x of out) {
      expect(Number.isFinite(x)).toBe(true);
      peak = Math.max(peak, Math.abs(x));
      energy += x * x;
    }
    expect(peak).toBeCloseTo(r.level, 5);
    expect(energy).toBeGreaterThan(0);
    // ends (almost) silent: no click at the end
    expect(Math.abs(out[out.length - 1] ?? 1)).toBeLessThan(0.05);
  });

  it('is deterministic for a given seed', () => {
    const r = getRecipe('paper-tear', 1);
    expect(renderRecipe(r, SR, 7)).toEqual(renderRecipe(r, SR, 7));
  });
});

describe('createSynthCache', () => {
  function fakeCtx() {
    let created = 0;
    const ctx = {
      sampleRate: SR,
      createBuffer(_ch: number, length: number, sampleRate: number) {
        created++;
        const data = new Float32Array(length);
        return { length, sampleRate, duration: length / sampleRate, getChannelData: () => data };
      },
    };
    return { ctx: ctx as unknown as BaseAudioContext, created: () => created };
  }

  it('renders once per (name, variant) and reuses the buffer', () => {
    const { ctx, created } = fakeCtx();
    const cache = createSynthCache();
    const a = cache.get(ctx, 'tap-bell');
    const b = cache.get(ctx, 'tap-bell');
    expect(a).not.toBeNull();
    expect(a).toBe(b);
    expect(a?.length).toBe(Math.round(recipeDuration(getRecipe('tap-bell')) * SR));
    cache.get(ctx, 'paper-tear', 0);
    cache.get(ctx, 'paper-tear', 1);
    cache.get(ctx, 'paper-tear', 1);
    expect(created()).toBe(3);
    expect(cache.size).toBe(3);
    cache.clear();
    expect(cache.size).toBe(0);
  });

  it('returns null instead of throwing when the context cannot create buffers', () => {
    const cache = createSynthCache();
    const broken = {
      sampleRate: SR,
      createBuffer() {
        throw new Error('nope');
      },
    } as unknown as BaseAudioContext;
    expect(cache.get(broken, 'gift-pop')).toBeNull();
  });
});
