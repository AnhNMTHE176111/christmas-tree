import { LANDMARK_SNOW, LandmarkKit, type LandmarkBuilder, type Vec3 } from '@/scene/landmarks/kit';

export const SLUG = 'thang-long-capital';
export const TRIANGLE_BUDGET = 1900;
/** Same strings, same order as the checklist of plan 16 §6. */
export const SIGNATURE: readonly string[] = [
  'two white towers flanking the centre',
  'dark balcony slot down the middle of each tower',
  'uneven notched crown',
  'dark glass podium with white piers',
  'lit shop strip with red and green signs',
  'right tower set back and rotated',
  'street trees and white globe-cluster lamps',
];

const WHITE = '#f1f3f5';
const TRIM = '#dfe3e6';
const SLOT = '#59636e';
const GLASS = '#5b6f86';
const BALCONY = '#3d4652';
const RECESS = '#8b949d';
const PODIUM = '#2b3644';
const PODIUM_WIN = '#3a4a5e';
const SIGN_RED = '#d5343c';
const SIGN_GREEN = '#2e9b5a';
const SHOP_LIT = '#ffe0a8';
const LIT = ['#ffd58a', '#ffe8b8', '#cfe6ff'] as const;
const BALCONY_LIT = ['#ffd58a', '#ffb86b'] as const;
const TREE = '#2f6f3e';
const TRUNK = '#6b4a34';
const LAMP_POLE = '#3f8f5a';
const LAMP = '#fff1d6';
/** Towers stand on the ground: no extra hill. */
const LIFT = 0;

/** Storey pitch of the towers (35 floors squeezed into ~5 m). */
const FLOOR = 0.232;
/** Width of one tower wing: outer window column, balcony band, white fin at the slot. */
const WING = 0.72;
const WIN_STRIP = 0.3;
const BAND = 0.32;

/**
 * Front of one white wing as in the photo: a single column of windows on the outer white strip,
 * then a band of recessed balconies (dark cells between white slab edges), then the white fin that
 * lines the central slot. `x0` is the left edge of the wing on a wall facing +Z at depth `z`.
 */
function wingFront(
  kit: LandmarkKit,
  x0: number,
  z: number,
  rows: number,
  outerLeft: boolean,
): void {
  const stripX = outerLeft ? x0 : x0 + WING - WIN_STRIP;
  const bandX = outerLeft ? x0 + WIN_STRIP : x0 + WING - WIN_STRIP - BAND;
  kit.windows({
    origin: [stripX, 1.0, z],
    cols: 1,
    rows,
    cellW: WIN_STRIP,
    cellH: FLOOR,
    winW: 0.14,
    winH: 0.13,
    dark: GLASS,
    lit: LIT,
    litRatio: 0.32,
  });
  // Shaded recess behind the balconies: the band reads as one grey stripe with light slab edges.
  const top = 1.0 + rows * FLOOR;
  const back = z + 0.006;
  kit.quad(
    [bandX, 1.0, back],
    [bandX + BAND, 1.0, back],
    [bandX + BAND, top, back],
    [bandX, top, back],
    RECESS,
  );
  kit.windows({
    origin: [bandX, 1.0, z],
    cols: 1,
    rows,
    cellW: BAND,
    cellH: FLOOR,
    winW: 0.3,
    winH: 0.16,
    dark: BALCONY,
    lit: BALCONY_LIT,
    litRatio: 0.4,
  });
}

/** Two columns in the recessed slot between the wings: windows on the left, balconies on the right. */
function slotFront(kit: LandmarkKit, origin: Vec3, rows: number): void {
  kit.windows({
    origin,
    cols: 1,
    rows,
    cellW: 0.24,
    cellH: FLOOR,
    winW: 0.13,
    winH: 0.13,
    dark: GLASS,
    lit: LIT,
    litRatio: 0.35,
  });
  kit.windows({
    origin: [origin[0] + 0.24, origin[1], origin[2]],
    cols: 1,
    rows,
    cellW: 0.3,
    cellH: FLOOR,
    winW: 0.28,
    winH: 0.15,
    dark: BALCONY,
    lit: BALCONY_LIT,
    litRatio: 0.45,
  });
}

export const build: LandmarkBuilder = (opts) => {
  const kit = new LandmarkKit(0x71c1, LIFT);

  // 1-3. Dark glass podium with white piers, one storey of shops at the bottom.
  kit.box(-3.4, 3.4, 0, 0.9, -1.0, 0.7, PODIUM, { top: TRIM });
  for (let i = 0; i < 9; i++) {
    const x = -3.36 + i * 0.84;
    kit.box(x - 0.04, x + 0.04, 0.26, 0.9, 0.7, 0.75, TRIM, { faces: 'xXZ' });
  }
  kit.windows({
    origin: [-3.32, 0.3, 0.7],
    cols: 16,
    rows: 3,
    cellW: 0.415,
    cellH: 0.2,
    winW: 0.33,
    winH: 0.15,
    dark: PODIUM_WIN,
    lit: ['#ffd58a', '#cfe6ff'],
    litRatio: 0.3,
  });

  // 4. Lit shop strip and its signs: red, red over green, small red.
  kit.windows({
    origin: [-3.3, 0.02, 0.7],
    cols: 8,
    rows: 1,
    cellW: 0.83,
    cellH: 0.22,
    winW: 0.72,
    winH: 0.2,
    dark: '#1f2730',
    lit: [SHOP_LIT],
    litRatio: 0.75,
    glow: 0.9,
  });
  const signZ = 0.715;
  const sign = (x0: number, x1: number, y0: number, y1: number, color: string): void => {
    kit.quad([x0, y0, signZ], [x1, y0, signZ], [x1, y1, signZ], [x0, y1, signZ], color, {
      glow: 0.7,
      shade: false,
    });
  };
  // As in the photo: the red cafe sign under the left slab, the red-over-green convenience store
  // sign under the right slab of tower A, a small red one on the far right. All at |x| > 1.3 so
  // the tree does not hide them when the landmark is straight behind it.
  sign(-3.25, -2.6, 0.2, 0.27, SIGN_RED);
  sign(-2.05, -1.4, 0.235, 0.27, SIGN_RED);
  sign(-2.05, -1.4, 0.2, 0.235, SIGN_GREEN);
  sign(2.3, 2.9, 0.2, 0.27, SIGN_RED);

  // 5. Tower A: big and near on the left wing. Left slab tallest, slot lowest (notched crown).
  kit.box(-3.35, -2.63, 0.9, 6.05, -0.8, 0.5, WHITE, { top: LANDMARK_SNOW });
  kit.box(-3.25, -2.75, 6.05, 6.2, -0.6, 0.3, TRIM, { top: LANDMARK_SNOW });
  kit.box(-2.07, -1.35, 0.9, 5.8, -0.8, 0.5, WHITE, { top: LANDMARK_SNOW });
  kit.box(-2.63, -2.07, 0.9, 5.55, -0.8, 0.1, SLOT, { faces: 'YZ', top: TRIM });
  wingFront(kit, -3.35, 0.5, 21, true);
  wingFront(kit, -2.07, 0.5, 20, false);
  slotFront(kit, [-2.62, 1.0, 0.1], 19);
  // Right side wall (the phone sees it as the tower turns): two window columns, as in the aerial.
  kit.windows({
    origin: [-1.35, 1.0, 0.3],
    right: [0, 0, -1],
    cols: 2,
    rows: 20,
    cellW: 0.4,
    cellH: FLOOR,
    winW: 0.14,
    winH: 0.13,
    dark: GLASS,
    lit: LIT,
    litRatio: 0.3,
  });

  // 6. Tower B: set back and rotated on the right wing; its body goes through the podium.
  kit.push(2.2, 0, -0.55, -28);
  kit.box(-1.0, -0.28, 0, 5.85, -0.65, 0.5, WHITE, { top: LANDMARK_SNOW });
  kit.box(0.28, 1.0, 0, 5.6, -0.65, 0.5, WHITE, { top: LANDMARK_SNOW });
  kit.box(-0.28, 0.28, 0, 5.35, -0.65, 0.12, SLOT, { faces: 'YZ', top: TRIM });
  wingFront(kit, -1.0, 0.5, 20, true);
  wingFront(kit, 0.28, 0.5, 19, false);
  slotFront(kit, [-0.27, 1.0, 0.12], 18);
  // Side wall facing the viewer after the yaw: blank corner, balcony band, two window columns.
  kit.windows({
    origin: [1.0, 1.0, 0.18],
    right: [0, 0, -1],
    cols: 1,
    rows: 19,
    cellW: BAND,
    cellH: FLOOR,
    winW: 0.3,
    winH: 0.16,
    dark: BALCONY,
    lit: BALCONY_LIT,
    litRatio: 0.4,
  });
  kit.windows({
    origin: [1.0, 1.0, -0.14],
    right: [0, 0, -1],
    cols: 2,
    rows: 19,
    cellW: 0.25,
    cellH: FLOOR,
    winW: 0.14,
    winH: 0.13,
    dark: GLASS,
    lit: LIT,
    litRatio: 0.3,
  });
  kit.pop();

  // 7. Street trees and white globe-cluster lamps (dropped on the low tier).
  kit.detail(() => {
    // Crowns stay inside the |x| <= 3.6, |z| <= 1.95 envelope (the plan's z = 1.6..1.7 poked out).
    const trees: readonly (readonly [number, number])[] = [
      [-3.1, 1.45],
      [-1.75, 1.5],
      [0.0, 1.5],
      [1.75, 1.5],
      [3.05, 1.4],
    ];
    for (const [x, z] of trees) {
      kit.prism(x, z, 0, 0.5, 0.045, 0.035, 4, TRUNK, { cap: false });
      kit.blob(x, 0.85, z, 0.42, TREE, { top: LANDMARK_SNOW });
    }
    const globes: readonly (readonly [number, number])[] = [
      [-0.12, 0.55],
      [0.12, 0.55],
      [-0.09, 0.72],
      [0.09, 0.72],
      [-0.05, 0.86],
      [0.05, 0.86],
      [0, 0.98],
    ];
    for (const [x, z] of [
      [-2.45, 1.5],
      [2.45, 1.5],
    ] as const) {
      kit.prism(x, z, 0, 0.95, 0.02, 0.02, 3, LAMP_POLE, { cap: false });
      for (const [dx, y] of globes) {
        kit.blob(x + dx, y, z, 0.07, LAMP, { glow: 1.6, shade: false, sides: 3 });
      }
    }
  });

  return kit.finish(`landmark:${SLUG}`, opts, -2.75);
};
