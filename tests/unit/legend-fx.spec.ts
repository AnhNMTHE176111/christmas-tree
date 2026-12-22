import { describe, expect, it } from 'vitest';
import {
  burstVelocity,
  LEGEND_BURST_AT,
  LEGEND_CARD_AT,
  LEGEND_FIT,
  LEGEND_LAND_AT,
  LEGEND_TIMELINE,
  legendCardLayout,
  legendPhaseAt,
  particleAlpha,
  rayAngles,
  spiralIn,
  stepParticle,
  type Particle,
} from '@/gifts/reveals/legend-fx';

describe('legend timeline', () => {
  it('runs charge → burst → card → idle in about 2.5 s', () => {
    expect(LEGEND_BURST_AT).toBeCloseTo(0.55, 5);
    expect(LEGEND_CARD_AT).toBeGreaterThan(LEGEND_BURST_AT);
    expect(LEGEND_LAND_AT).toBeGreaterThan(LEGEND_CARD_AT);
    // The panel slides in after the card has landed, idle starts after the panel.
    expect(LEGEND_BURST_AT + LEGEND_TIMELINE.panelAfterBurst).toBeGreaterThanOrEqual(
      LEGEND_LAND_AT,
    );
    expect(LEGEND_TIMELINE.idle).toBeGreaterThan(LEGEND_BURST_AT + LEGEND_TIMELINE.panelAfterBurst);
    expect(LEGEND_TIMELINE.idle).toBeGreaterThanOrEqual(2.2);
    expect(LEGEND_TIMELINE.idle).toBeLessThanOrEqual(2.8);
    // The flash is over well before the card lands.
    expect(LEGEND_TIMELINE.flashIn + LEGEND_TIMELINE.flashOut).toBeLessThan(
      LEGEND_LAND_AT - LEGEND_BURST_AT,
    );
    expect(LEGEND_TIMELINE.reduced).toBeLessThan(0.6);
  });

  it('maps time to phases', () => {
    expect(legendPhaseAt(0)).toBe('charge');
    expect(legendPhaseAt(0.3)).toBe('charge');
    expect(legendPhaseAt(LEGEND_BURST_AT)).toBe('burst');
    expect(legendPhaseAt(LEGEND_CARD_AT + 0.01)).toBe('card');
    expect(legendPhaseAt(LEGEND_LAND_AT)).toBe('card');
    expect(legendPhaseAt(LEGEND_TIMELINE.idle)).toBe('idle');
    expect(legendPhaseAt(99)).toBe('idle');
  });
});

describe('legendCardLayout', () => {
  const views = [
    { width: 430, height: 932, top: 12, panelTop: 748 },
    { width: 390, height: 844, top: 12, panelTop: 650 },
    { width: 375, height: 667, top: 12, panelTop: 470 },
    { width: 1280, height: 800, top: 12, panelTop: 560 },
  ];
  it.each(views)('centres card + pop-out in the free area ($width×$height)', (v) => {
    const l = legendCardLayout(v);
    const compTop = l.cy - l.height / 2 - l.pop;
    const compBottom = l.cy + l.height / 2;
    expect((compTop + compBottom) / 2).toBeCloseTo((v.top + v.panelTop) / 2, 6);
    expect(l.compositeY).toBeCloseTo((v.top + v.panelTop) / 2, 6);
    expect(l.cx).toBe(v.width / 2);
    // Fits: inside the free area and the screen width, never wider than the cap.
    expect(compTop).toBeGreaterThanOrEqual(v.top);
    expect(compBottom).toBeLessThanOrEqual(v.panelTop);
    expect(l.width).toBeLessThanOrEqual(v.width * LEGEND_FIT.fillWidth + 1e-9);
    expect(l.width).toBeLessThanOrEqual(LEGEND_FIT.maxWidth + 1e-9);
    expect(l.width / l.height).toBeCloseTo(LEGEND_FIT.aspect, 6);
    expect(l.pop).toBeCloseTo(l.height * LEGEND_FIT.pop, 6);
    // Big enough to read as a card on every phone.
    expect(l.width).toBeGreaterThan(200);
  });

  it('is limited by height when the panel leaves little room', () => {
    const l = legendCardLayout({ width: 430, height: 600, top: 10, panelTop: 300 });
    expect(l.height * (1 + LEGEND_FIT.pop)).toBeCloseTo(0.9 * 290, 6);
  });

  it('survives a panel above the top (degenerate) without NaN', () => {
    const l = legendCardLayout({ width: 300, height: 400, top: 50, panelTop: 10 });
    for (const x of Object.values(l)) expect(Number.isFinite(x)).toBe(true);
    expect(l.height).toBeGreaterThan(0);
  });
});

describe('legend particles', () => {
  it('spirals from the start radius into the centre, accelerating', () => {
    const a = spiralIn(300, 0.5, 1.2, 0);
    expect(a.r).toBeCloseTo(300, 6);
    expect(a.x).toBeCloseTo(300 * Math.cos(0.5), 6);
    const b = spiralIn(300, 0.5, 1.2, 1);
    expect(b.r).toBeCloseTo(0, 6);
    expect(Math.hypot(b.x, b.y)).toBeCloseTo(0, 6);
    // ease-in: little movement in the first half, most in the second
    const half = spiralIn(300, 0.5, 1.2, 0.5).r;
    expect(300 - half).toBeLessThan(half);
    // clamps k
    expect(spiralIn(300, 0, 1, -1).r).toBeCloseTo(300, 6);
    expect(spiralIn(300, 0, 1, 2).r).toBeCloseTo(0, 6);
  });

  it('bursts outward with speed in range', () => {
    for (const [u1, u2] of [
      [0, 0],
      [0.25, 1],
      [0.6, 0.5],
      [0.999, 0.01],
    ] as const) {
      const v = burstVelocity(u1, u2, 100, 900);
      const s = Math.hypot(v.vx, v.vy);
      expect(s).toBeGreaterThanOrEqual(100 - 1e-9);
      expect(s).toBeLessThanOrEqual(900 + 1e-9);
    }
    const right = burstVelocity(0, 1, 100, 900);
    expect(right.vx).toBeCloseTo(900, 6);
    expect(right.vy).toBeCloseTo(0, 6);
  });

  const spark = (): Particle => ({
    x: 0,
    y: 0,
    vx: 400,
    vy: 0,
    age: 0,
    life: 1,
    size: 4,
    sprite: 0,
    sway: 0,
    phase: 0,
  });

  it('drag slows sparks down, gravity pulls them down, they die at end of life', () => {
    const p = spark();
    let alive = true;
    let steps = 0;
    let lastVx = p.vx;
    while (alive && steps < 1000) {
      alive = stepParticle(p, 1 / 60, 2.6, 140);
      if (alive) {
        expect(p.vx).toBeLessThan(lastVx);
        lastVx = p.vx;
      }
      steps++;
    }
    expect(alive).toBe(false);
    expect(steps).toBeGreaterThanOrEqual(59);
    expect(steps).toBeLessThanOrEqual(61);
    expect(p.x).toBeGreaterThan(0);
    expect(p.x).toBeLessThan(400); // drag: travels less than v·t
    expect(p.y).toBeGreaterThan(0); // fell under gravity (+y = down)
  });

  it('is frame-rate independent (drag integrated exactly)', () => {
    const a = spark();
    const b = spark();
    for (let i = 0; i < 30; i++) stepParticle(a, 1 / 30, 2.6, 0);
    for (let i = 0; i < 120; i++) stepParticle(b, 1 / 120, 2.6, 0);
    expect(a.vx).toBeCloseTo(b.vx, 6);
  });

  it('fades in and out over its life', () => {
    expect(particleAlpha({ age: 0, life: 1 })).toBe(0);
    expect(particleAlpha({ age: 0.04, life: 1 })).toBeCloseTo(0.5, 6);
    expect(particleAlpha({ age: 0.3, life: 1 })).toBe(1);
    expect(particleAlpha({ age: 0.8, life: 1 })).toBeCloseTo(0.5, 6);
    expect(particleAlpha({ age: 1, life: 1 })).toBe(0);
  });

  it('spreads god-ray wedges evenly', () => {
    const a = rayAngles(12, 0.3);
    expect(a).toHaveLength(12);
    expect(a[0]).toBeCloseTo(0.3, 6);
    expect(a[1]! - a[0]!).toBeCloseTo(Math.PI / 6, 6);
    expect(a[11]! - a[0]!).toBeCloseTo((11 / 12) * Math.PI * 2, 6);
  });
});
