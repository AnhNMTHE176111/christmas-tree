import {
  burstVelocity,
  clamp01,
  particleAlpha,
  rayAngles,
  spiralIn,
  stepParticle,
  type Particle,
} from './legend-fx';

/** Values the reveal's GSAP timeline tweens; the canvas reads them every frame. */
export interface LegendFxState {
  /** 0..1 anticipation: glow orb grows, charge particles converge. */
  charge: number;
  /** 0..1 god-ray opacity. */
  rays: number;
  /** God-ray angular speed (rad/s). */
  raysSpin: number;
  /** 0..1 shockwave progress (0 or 1 = invisible). */
  ring: number;
  /** 1 = keep spawning drifting idle sparkles. */
  drift: number;
}

export interface LegendCanvas {
  resize(width: number, height: number): void;
  /** Burst centre (= card centre) in CSS px; `spawnBox` = card size for idle sparkles. */
  setCentre(x: number, y: number, cardW: number, cardH: number): void;
  spawnCharge(count: number): void;
  /** Sparks flying out of the centre; `speed` scales their reach (1 = full-screen burst). */
  spawnBurst(count: number, speed?: number): void;
  /** Sparkles thrown off the card's edges as it lands. */
  spawnEdge(count: number): void;
  /** Step + draw. `dt` already scaled by the animation speed. */
  frame(dt: number, s: LegendFxState): void;
  /** Live particle counts (debug / tests). */
  counts(): { charge: number; sparks: number; drift: number };
  dispose(): void;
}

// Sprite atlas, built once per page (small offscreen canvases, never attached to the DOM).
const SPRITE = 64;
const S = {
  GlowWhite: 0,
  GlowViolet: 1,
  GlowPink: 2,
  GlowGold: 3,
  StarWhite: 4,
  StarViolet: 5,
  StarGold: 6,
  HeartPink: 7,
  HeartViolet: 8,
} as const;
const SPARK_SPRITES = [
  S.GlowWhite,
  S.GlowViolet,
  S.GlowPink,
  S.GlowGold,
  S.StarWhite,
  S.StarViolet,
  S.StarGold,
];
const DRIFT_SPRITES = [
  S.StarViolet,
  S.StarGold,
  S.GlowViolet,
  S.GlowPink,
  S.HeartPink,
  S.HeartViolet,
];
let sprites: HTMLCanvasElement[] | null = null;

function makeSprite(draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SPRITE;
  const g = c.getContext('2d');
  if (g) draw(g);
  return c;
}

function glow(color: string) {
  return makeSprite((g) => {
    const r = SPRITE / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.18, color);
    grad.addColorStop(0.45, color.replace(/[\d.]+\)$/, '0.35)'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, SPRITE, SPRITE);
  });
}

function star(color: string) {
  return makeSprite((g) => {
    const r = SPRITE / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r * 0.5);
    grad.addColorStop(0, color.replace(/[\d.]+\)$/, '0.7)'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, SPRITE, SPRITE);
    // 4-point twinkle: two thin concave diamonds.
    g.fillStyle = 'rgba(255,255,255,0.95)';
    for (const rot of [0, Math.PI / 2]) {
      g.save();
      g.translate(r, r);
      g.rotate(rot);
      g.beginPath();
      g.moveTo(0, -r * 0.95);
      g.quadraticCurveTo(r * 0.08, 0, 0, r * 0.95);
      g.quadraticCurveTo(-r * 0.08, 0, 0, -r * 0.95);
      g.fill();
      g.restore();
    }
    g.fillStyle = color;
    g.beginPath();
    g.arc(r, r, r * 0.12, 0, Math.PI * 2);
    g.fill();
  });
}

function heart(color: string) {
  return makeSprite((g) => {
    const r = SPRITE / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, color.replace(/[\d.]+\)$/, '0.45)'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, SPRITE, SPRITE);
    g.save();
    g.translate(r, r + 2);
    g.scale(0.55, 0.55);
    g.beginPath();
    g.moveTo(0, 18);
    g.bezierCurveTo(-30, -2, -22, -30, 0, -14);
    g.bezierCurveTo(22, -30, 30, -2, 0, 18);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.restore();
  });
}

function getSprites(): HTMLCanvasElement[] {
  if (sprites) return sprites;
  sprites = [
    glow('rgba(240,225,255,1)'),
    glow('rgba(160,90,255,1)'),
    glow('rgba(255,110,200,1)'),
    glow('rgba(255,209,102,1)'),
    star('rgba(245,235,255,1)'),
    star('rgba(180,120,255,1)'),
    star('rgba(255,214,120,1)'),
    heart('rgba(255,143,190,1)'),
    heart('rgba(190,130,255,1)'),
  ];
  return sprites;
}

interface ChargeDot {
  r0: number;
  a0: number;
  swirl: number;
  /** Charge value (0..1) at which it starts moving. */
  delay: number;
  size: number;
  sprite: number;
}

const MAX_SPARKS = 160;
const MAX_DRIFT = 40;
const DRIFT_RATE = 9; // per second

/**
 * Canvas2D effect layers of the legendary reveal. `canvas` (behind the card): glow orb, charge
 * streaks, god-rays, shockwave and drifting idle sparkles / hearts (DPR ≤ 1.5). `front` (over the card, DPR ≤ 2): burst
 * and landing sparks; it is only redrawn while sparks are alive. Additive blending.
 */
export function createLegendCanvas(
  canvas: HTMLCanvasElement,
  front: HTMLCanvasElement,
  rand: () => number = Math.random,
): LegendCanvas {
  const g = canvas.getContext('2d');
  const gf = front.getContext('2d');
  let frontDirty = false;
  const sp = getSprites();
  let W = 1;
  let H = 1;
  let cx = 0;
  let cy = 0;
  let cardW = 200;
  let cardH = 300;
  let rayRot = 0;
  let driftDebt = 0;
  let rayGrad: CanvasGradient | null = null;
  let rayGrad2: CanvasGradient | null = null;
  let rayR = 1;
  const charge: ChargeDot[] = [];
  const sparks: Particle[] = [];
  const drift: Particle[] = [];

  const rebuildGradients = () => {
    if (!g) return;
    rayR = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
    rayGrad = g.createRadialGradient(cx, cy, 0, cx, cy, rayR);
    rayGrad.addColorStop(0, 'rgba(255,240,255,0.5)');
    rayGrad.addColorStop(0.12, 'rgba(196,130,255,0.34)');
    rayGrad.addColorStop(0.5, 'rgba(142,68,255,0.12)');
    rayGrad.addColorStop(1, 'rgba(142,68,255,0)');
    rayGrad2 = g.createRadialGradient(cx, cy, 0, cx, cy, rayR * 0.8);
    rayGrad2.addColorStop(0, 'rgba(255,220,240,0.45)');
    rayGrad2.addColorStop(0.15, 'rgba(255,90,200,0.26)');
    rayGrad2.addColorStop(1, 'rgba(255,90,200,0)');
  };

  const newDrift = (): Particle => {
    const sprite = DRIFT_SPRITES[Math.floor(rand() * DRIFT_SPRITES.length)] ?? S.StarViolet;
    const side = rand() < 0.5 ? -1 : 1;
    return {
      x: side * cardW * (0.42 + rand() * 0.4),
      y: cardH * (-0.2 + rand() * 0.75),
      vx: 0,
      vy: -(22 + rand() * 36),
      age: 0,
      life: 2.6 + rand() * 2,
      size: sprite >= S.HeartPink ? 9 + rand() * 5 : 5 + rand() * 7,
      sprite,
      sway: 8 + rand() * 16,
      phase: rand() * Math.PI * 2,
    };
  };

  const drawSprite = (ctx: CanvasRenderingContext2D, p: Particle, alpha: number) => {
    if (alpha <= 0.01) return;
    const img = sp[p.sprite];
    if (!img) return;
    ctx.globalAlpha = alpha;
    const s = p.size;
    ctx.drawImage(img, cx + p.x - s, cy + p.y - s, s * 2, s * 2);
  };

  return {
    resize(width, height) {
      W = Math.max(1, width);
      H = Math.max(1, height);
      // The back layer is all soft glow (redrawn every frame): 1.5× is plenty. Sparks stay crisp.
      const dpr = window.devicePixelRatio || 1;
      const backDpr = Math.min(1.5, dpr);
      const frontDpr = Math.min(2, dpr);
      canvas.width = Math.round(W * backDpr);
      canvas.height = Math.round(H * backDpr);
      front.width = Math.round(W * frontDpr);
      front.height = Math.round(H * frontDpr);
      g?.setTransform(backDpr, 0, 0, backDpr, 0, 0);
      gf?.setTransform(frontDpr, 0, 0, frontDpr, 0, 0);
      rebuildGradients();
    },
    setCentre(x, y, w, h) {
      if (Math.abs(x - cx) < 0.5 && Math.abs(y - cy) < 0.5 && w === cardW && h === cardH) return;
      cx = x;
      cy = y;
      cardW = w;
      cardH = h;
      rebuildGradients();
    },
    spawnCharge(count) {
      const reach = Math.hypot(W, H) * 0.5;
      for (let i = 0; i < count; i++) {
        charge.push({
          r0: reach * (0.45 + rand() * 0.55),
          a0: rand() * Math.PI * 2,
          swirl: 0.8 + rand() * 1.2,
          delay: rand() * 0.45,
          size: 3 + rand() * 6,
          sprite: rand() < 0.5 ? S.GlowViolet : rand() < 0.5 ? S.GlowWhite : S.GlowPink,
        });
      }
    },
    spawnBurst(count, speed = 1) {
      charge.length = 0;
      const reach = Math.hypot(W, H) * speed;
      for (let i = 0; i < count && sparks.length < MAX_SPARKS; i++) {
        const v = burstVelocity(rand(), rand(), reach * 0.25, reach * 1.25);
        const sprite = SPARK_SPRITES[Math.floor(rand() * SPARK_SPRITES.length)] ?? S.GlowWhite;
        sparks.push({
          x: 0,
          y: 0,
          vx: v.vx,
          vy: v.vy,
          age: 0,
          life: 0.7 + rand() * 0.9,
          size: sprite >= S.StarWhite ? 7 + rand() * 9 : 3 + rand() * 6,
          sprite,
          sway: 0,
          phase: 0,
        });
      }
    },
    spawnEdge(count) {
      const per = 2 * (cardW + cardH);
      for (let i = 0; i < count && sparks.length < MAX_SPARKS; i++) {
        // A point on the card's outline and its outward normal.
        let d = rand() * per;
        let x: number, y: number, nx: number, ny: number;
        if (d < cardW) [x, y, nx, ny] = [d - cardW / 2, -cardH / 2, 0, -1];
        else if ((d -= cardW) < cardH) [x, y, nx, ny] = [cardW / 2, d - cardH / 2, 1, 0];
        else if ((d -= cardH) < cardW) [x, y, nx, ny] = [cardW / 2 - d, cardH / 2, 0, 1];
        else [x, y, nx, ny] = [-cardW / 2, cardH / 2 - (d - cardW), -1, 0];
        const sp0 = 90 + rand() * 260;
        const tang = (rand() - 0.5) * 120;
        const sprite = SPARK_SPRITES[Math.floor(rand() * SPARK_SPRITES.length)] ?? S.StarGold;
        sparks.push({
          x,
          y,
          vx: nx * sp0 - ny * tang,
          vy: ny * sp0 + nx * tang,
          age: 0,
          life: 0.5 + rand() * 0.6,
          size: sprite >= S.StarWhite ? 6 + rand() * 8 : 3 + rand() * 4,
          sprite,
          sway: 0,
          phase: 0,
        });
      }
    },
    frame(dt, s) {
      if (!g) return;
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';

      // Glow orb building at the centre (+ a faint ring closing in on it).
      if (s.charge > 0.01) {
        const c = Math.min(1, s.charge * 1.4);
        const r = 50 + 210 * s.charge;
        const orb = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        orb.addColorStop(0, `rgba(255,248,255,${0.95 * c})`);
        orb.addColorStop(0.12, `rgba(230,200,255,${0.8 * c})`);
        orb.addColorStop(0.4, `rgba(160,90,255,${0.45 * c})`);
        orb.addColorStop(1, 'rgba(142,68,255,0)');
        g.globalAlpha = 1;
        g.fillStyle = orb;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
        const inward = Math.hypot(W, H) * 0.5 * (1 - s.charge) + 30;
        g.globalAlpha = 0.5 * c * (1 - s.charge * 0.6);
        g.strokeStyle = 'rgba(214,170,255,1)';
        g.lineWidth = 2 + 6 * s.charge;
        g.beginPath();
        g.arc(cx, cy, inward, 0, Math.PI * 2);
        g.stroke();
      }

      // Charge streaks spiralling in (tail points back outward along the path).
      if (charge.length) {
        g.lineCap = 'round';
        for (const d of charge) {
          const k = clamp01((s.charge - d.delay) / (1 - d.delay));
          if (k <= 0 || k >= 1) continue;
          const a = spiralIn(d.r0, d.a0, d.swirl, k);
          const b = spiralIn(d.r0, d.a0, d.swirl, Math.max(0, k - 0.12 - 0.1 * k));
          g.globalAlpha = Math.min(1, k * 6);
          g.strokeStyle = d.sprite === S.GlowPink ? 'rgba(255,150,220,1)' : 'rgba(225,195,255,1)';
          g.lineWidth = 1.5 + d.size * 0.35;
          g.beginPath();
          g.moveTo(cx + b.x, cy + b.y);
          g.lineTo(cx + a.x, cy + a.y);
          g.stroke();
          const img = sp[d.sprite];
          const sz = d.size * 1.6;
          if (img) g.drawImage(img, cx + a.x - sz, cy + a.y - sz, sz * 2, sz * 2);
        }
      }

      // God-rays: two counter-rotating fans (violet wide, magenta narrow).
      rayRot += s.raysSpin * dt;
      if (s.rays > 0.01 && rayGrad && rayGrad2) {
        g.globalAlpha = s.rays;
        for (const [grad, count, width, rot, scale] of [
          [rayGrad, 12, 0.13, rayRot, 1],
          [rayGrad2, 9, 0.07, -rayRot * 0.7 + 0.3, 0.8],
        ] as const) {
          g.fillStyle = grad;
          g.beginPath();
          for (const a of rayAngles(count, rot)) {
            g.moveTo(cx, cy);
            g.arc(cx, cy, rayR * scale, a, a + width);
            g.closePath();
          }
          g.fill();
        }
      }

      // Shockwave ring.
      if (s.ring > 0.001 && s.ring < 0.999) {
        const r = 20 + s.ring * Math.hypot(W, H) * 0.55;
        const fade = 1 - s.ring;
        g.globalAlpha = fade * 0.55;
        g.strokeStyle = 'rgba(190,120,255,1)';
        g.lineWidth = 26 * fade + 4;
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = fade;
        g.strokeStyle = 'rgba(255,240,255,1)';
        g.lineWidth = 5 * fade + 1;
        g.stroke();
      }

      // Burst / landing sparks, in front of the card. Cleared once more after the last one dies.
      if (gf && (sparks.length || frontDirty)) {
        gf.clearRect(0, 0, W, H);
        gf.globalCompositeOperation = 'lighter';
        for (let i = sparks.length - 1; i >= 0; i--) {
          const p = sparks[i]!;
          if (!stepParticle(p, dt, 2.6, 140)) {
            sparks.splice(i, 1);
            continue;
          }
          drawSprite(gf, p, particleAlpha(p));
        }
        gf.globalAlpha = 1;
        frontDirty = sparks.length > 0;
      }

      // Idle drift.
      if (s.drift > 0) {
        driftDebt += dt * DRIFT_RATE;
        while (driftDebt >= 1) {
          driftDebt -= 1;
          if (drift.length < MAX_DRIFT) drift.push(newDrift());
        }
      }
      for (let i = drift.length - 1; i >= 0; i--) {
        const p = drift[i]!;
        if (!stepParticle(p, dt, 0, -4)) {
          drift.splice(i, 1);
          continue;
        }
        const tw = 0.65 + 0.35 * Math.sin(p.phase * 3 + p.age * 6);
        drawSprite(g, p, particleAlpha(p) * tw * s.drift);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    },
    counts: () => ({ charge: charge.length, sparks: sparks.length, drift: drift.length }),
    dispose() {
      charge.length = 0;
      sparks.length = 0;
      drift.length = 0;
      // Free the backing store right away (iOS keeps canvas memory until GC otherwise).
      canvas.width = canvas.height = 0;
      front.width = front.height = 0;
    },
  };
}
