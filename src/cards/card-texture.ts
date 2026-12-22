import { CanvasTexture, SRGBColorSpace } from 'three';
import { CARD_TEXTURE_ANISOTROPY, CARD_TEXTURE_CELL, COLORS } from '@/config';
import { STRINGS } from '@/ui/strings';

/** Fonts used on the canvas card faces (loaded via Google Fonts in index.html, plan 03). */
export const CARD_FONTS = ['700 200px "Dancing Script"', '600 40px "Be Vietnam Pro"'];

export interface CardAtlas {
  texture: CanvasTexture;
  /** UV rect (offset x, offset y, width, height) of a card's cell, for the instanced shader. */
  cellUv(index: number): [number, number, number, number];
  /** (Re)draw one card face. `index` is the atlas cell, `id` the printed number. */
  draw(index: number, id: number, viewed: boolean): void;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Small holly sprig (two leaves + berries) used as a corner ornament. */
function holly(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = COLORS.pine;
  for (const a of [-0.6, 0.6]) {
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.9, s * 0.38, s * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = COLORS.red;
  for (const [bx, by] of [
    [-s * 0.25, 0],
    [s * 0.25, 0],
    [0, s * 0.3],
  ] as const) {
    ctx.beginPath();
    ctx.arc(bx, by, s * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * One canvas atlas for all hanging cards (cols × rows cells) so the 9 cards render in a single
 * instanced draw call. Cell layout: cream face, thin gold frame, big Dancing Script number,
 * "thiệp" caption, a string hole at the top, a ✓ badge once viewed.
 */
export function createCardAtlas(count: number): CardAtlas {
  const { w, h } = CARD_TEXTURE_CELL;
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const canvas = document.createElement('canvas');
  canvas.width = cols * w;
  canvas.height = rows * h;
  const ctx = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = CARD_TEXTURE_ANISOTROPY;
  texture.flipY = true;

  const origin = (index: number) => ({ x: (index % cols) * w, y: Math.floor(index / cols) * h });

  return {
    texture,
    cellUv(index) {
      const { x, y } = origin(index);
      // flipY: canvas top row maps to v = 1.
      return [x / canvas.width, 1 - (y + h) / canvas.height, w / canvas.width, h / canvas.height];
    },
    draw(index, id, viewed) {
      const { x, y } = origin(index);
      ctx.save();
      ctx.translate(x, y);
      ctx.clearRect(0, 0, w, h);
      const r = w * 0.07;
      // Face
      roundRect(ctx, 2, 2, w - 4, h - 4, r);
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#fffaf0');
      grad.addColorStop(1, COLORS.cream);
      ctx.fillStyle = grad;
      ctx.fill();
      // Gold frame (outer edge + inner hairline)
      ctx.lineWidth = 10;
      ctx.strokeStyle = COLORS.gold;
      roundRect(ctx, 7, 7, w - 14, h - 14, r * 0.8);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = COLORS.goldDeep;
      roundRect(ctx, 22, 22, w - 44, h - 44, r * 0.5);
      ctx.stroke();
      // String hole
      ctx.fillStyle = COLORS.goldDeep;
      ctx.beginPath();
      ctx.arc(w / 2, 40, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5a4630';
      ctx.beginPath();
      ctx.arc(w / 2, 40, 6, 0, Math.PI * 2);
      ctx.fill();
      // Corner holly
      holly(ctx, 58, 70, 22);
      holly(ctx, w - 58, 70, 22);
      // Number
      ctx.fillStyle = COLORS.redDeep;
      ctx.strokeStyle = COLORS.redDeep;
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const size = id >= 10 ? 170 : 230;
      ctx.font = `700 ${size}px "Dancing Script", "Brush Script MT", cursive`;
      const nx = w / 2 + (id >= 10 ? 0 : -6);
      ctx.strokeText(String(id), nx, h * 0.66);
      ctx.fillText(String(id), nx, h * 0.66);
      // Caption
      ctx.fillStyle = COLORS.ink;
      ctx.font = '600 40px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillText(STRINGS.cardFaceLabel, w / 2, h * 0.83);
      // Viewed badge
      if (viewed) {
        const bx = w - 62;
        const by = h - 62;
        ctx.fillStyle = COLORS.gold;
        ctx.beginPath();
        ctx.arc(bx, by, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = COLORS.goldDeep;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(bx - 13, by + 1);
        ctx.lineTo(bx - 3, by + 11);
        ctx.lineTo(bx + 14, by - 10);
        ctx.stroke();
      }
      ctx.restore();
      texture.needsUpdate = true;
    },
  };
}

/** Resolve once the card fonts are usable (or after a short timeout; never rejects). */
export async function waitForCardFonts(timeoutMs = 4000): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const load = Promise.all(CARD_FONTS.map((f) => document.fonts.load(f).catch(() => []))).then(
    () => document.fonts.ready,
  );
  await Promise.race([load, new Promise((r) => setTimeout(r, timeoutMs))]);
}
