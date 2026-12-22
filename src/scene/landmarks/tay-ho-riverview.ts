import { LANDMARK_SNOW, LandmarkKit, type LandmarkBuilder, type Vec3 } from '@/scene/landmarks/kit';

export const SLUG = 'tay-ho-riverview';
export const TRIANGLE_BUDGET = 1900;
/** Same strings, same order as the checklist of plan 16 §9. */
export const SIGNATURE: readonly string[] = [
  'rounded half-cylinder end on the left',
  'cream and tan horizontal bands wrapping the curve',
  'brown lower floors with grey panels',
  'dark-brown vertical fins on the flat facade',
  'second slab tower behind on the right',
  'red RIVERVIEW sign on the roof of the curved end',
  'flat roofs with parapet blocks',
];

const CREAM = '#efe2c6';
const TAN = '#c8a67a';
const BROWN = '#7b5238';
const PANEL = '#b3b1ab';
const FIN = '#5a3a28';
const WINDOW = '#4a3a30';
const REAR = '#eadcc0';
const REAR_STRIPE = '#6e4a33';
const JOINT = '#9a7552';
const ROOF = '#d9ccb0';
const SIGN = '#e02b35';
const LIT = ['#ffd9a0', '#ffe8b8'] as const;
const PANEL_LIT = ['#ffe0a8'] as const;

/** Towers stand on the ground (plan 16 §1). */
const LIFT = 0;

/** Curved end: half cylinder facing -X, centre (CX, CZ), radius R, SIDES facets. */
const CX = -2.45;
const CZ = 0.1;
const R = 0.95;
const SIDES = 8;
const ARC_FROM = 180;
const ARC_TO = 360;

/** Brown podium floors, then FLOORS cream floors up to the roof. */
const BASE_TOP = 1.35;
const ROOF_Y = 5.8;
const FLOORS = 18;
const FLOOR_H = 0.247;

/** Flat slab of the main tower: right edge, window grid. */
const SLAB_X1 = 0;
const SLAB_COLS = 8;
const SLAB_CELL = 0.3;
const SLAB_WIN_X = -2.42;

/** Second tower, set back behind the podium. */
const REAR_X0 = 0.35;
const REAR_TOP = 5.45;
const REAR_X1 = 2.85;
const PODIUM_X1 = 3.0;
const REAR_COLS = 7;
const REAR_CELL = 0.34;

/** Point of the curved end at facet index j (0..SIDES), radius r. */
const arcPoint = (j: number, r = R): Vec3 => {
  const phi = ((ARC_FROM + ((ARC_TO - ARC_FROM) * j) / SIDES) * Math.PI) / 180;
  return [CX + r * Math.sin(phi), 0, CZ + r * Math.cos(phi)];
};

export const build: LandmarkBuilder = (opts) => {
  const kit = new LandmarkKit(0x7a40, LIFT);
  const arc = { from: ARC_FROM, to: ARC_TO };

  // 1-2. Curved end: brown podium, cream shaft with a snow cap.
  kit.prism(CX, CZ, 0, BASE_TOP, R, R, SIDES, BROWN, { ...arc, cap: false });
  kit.prism(CX, CZ, BASE_TOP, ROOF_Y, R, R, SIDES, CREAM, { ...arc, top: LANDMARK_SNOW });

  // 3. Tan floor bands wrapping the curve.
  for (let i = 0; i < FLOORS; i++) {
    const y = BASE_TOP + i * FLOOR_H;
    kit.prism(CX, CZ, y, y + 0.11, R + 0.012, R + 0.012, SIDES, TAN, { ...arc, cap: false });
  }

  // 4 + 7. One column of windows (cream shaft) and of grey panels (podium) per facet.
  for (let j = 0; j < SIDES; j++) {
    const a = arcPoint(j);
    const b = arcPoint(j + 1);
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const right: Vec3 = [(b[0] - a[0]) / len, 0, (b[2] - a[2]) / len];
    kit.windows({
      origin: [a[0], 1.4, a[2]],
      right,
      cols: 1,
      rows: FLOORS,
      cellW: len,
      cellH: FLOOR_H,
      winW: 0.2,
      winH: 0.1,
      dark: WINDOW,
      lit: LIT,
      litRatio: 0.35,
    });
    kit.windows({
      origin: [a[0], 0.15, a[2]],
      right,
      cols: 1,
      rows: 4,
      cellW: len,
      cellH: 0.29,
      winW: 0.24,
      winH: 0.17,
      dark: PANEL,
      lit: PANEL_LIT,
      litRatio: 0.15,
    });
  }

  // 5. Flat slab of the main tower, cream above the brown podium floors. The photo shows it about
  // 2.5 curve radii wide, so it runs to x = 0 (the plan's -0.5 left a gap the photo does not have).
  kit.box(CX, SLAB_X1, BASE_TOP, ROOF_Y, -0.85, 1.05, CREAM, { top: LANDMARK_SNOW, faces: 'XYzZ' });
  kit.box(CX, SLAB_X1, 0, BASE_TOP, -0.85, 1.05, BROWN, { faces: 'XzZ' });
  kit.windows({
    origin: [SLAB_WIN_X, 1.4, 1.05],
    cols: SLAB_COLS,
    rows: FLOORS,
    cellW: SLAB_CELL,
    cellH: FLOOR_H,
    winW: 0.19,
    winH: 0.12,
    dark: WINDOW,
    lit: LIT,
    litRatio: 0.35,
  });

  // Windows on the right gable, seen when the ring turns the landmark to the left of the tree.
  kit.windows({
    origin: [SLAB_X1, 1.4, 1.0],
    right: [0, 0, -1],
    cols: 3,
    rows: FLOORS,
    cellW: 0.4,
    cellH: FLOOR_H,
    winW: 0.2,
    winH: 0.12,
    dark: WINDOW,
    lit: LIT,
    litRatio: 0.35,
  });

  // 6. Dark-brown vertical fins: at the curve joint, every two window columns and at the edge.
  kit.box(-2.47, -2.4, BASE_TOP, ROOF_Y, 1.05, 1.09, FIN, { faces: 'xXZ' });
  for (let k = 2; k < SLAB_COLS; k += 2) {
    // The photo shows one deep fin in the middle of the slab and thinner ones beside it.
    const x = SLAB_WIN_X + k * SLAB_CELL;
    const half = k === SLAB_COLS / 2 ? 0.05 : 0.03;
    kit.box(x - half, x + half, BASE_TOP, ROOF_Y, 1.05, 1.09, FIN, { faces: 'xXZ' });
  }
  kit.box(SLAB_X1 - 0.07, SLAB_X1, BASE_TOP, ROOF_Y, 1.05, 1.09, FIN, { faces: 'xXZ' });

  // 7. Grey panels on the brown podium of the flat slab.
  kit.windows({
    origin: [SLAB_WIN_X, 0.15, 1.05],
    cols: SLAB_COLS,
    rows: 4,
    cellW: SLAB_CELL,
    cellH: 0.29,
    winW: 0.24,
    winH: 0.17,
    dark: PANEL,
    lit: PANEL_LIT,
    litRatio: 0.15,
  });

  // 8. Roof: plant room on the slab, red RIVERVIEW letters on the curved end.
  kit.box(-2.0, -0.4, ROOF_Y, 6.0, -0.5, 0.6, ROOF, { top: LANDMARK_SNOW });
  kit.push(-2.55, ROOF_Y, 0.75, -15);
  kit.text('RIVERVIEW', {
    center: [0, 0.21, 0],
    width: 1.4,
    height: 0.34,
    color: SIGN,
    glow: 0.9,
  });
  for (const x of [-0.5, 0.5]) kit.box(x - 0.02, x + 0.02, 0, 0.06, -0.03, 0, FIN);
  kit.pop();

  // 9. Brown podium under the second tower, grey panels on its front.
  kit.box(SLAB_X1, PODIUM_X1, 0, BASE_TOP, -1.5, 0.7, BROWN, { top: LANDMARK_SNOW, faces: 'XYzZ' });
  kit.windows({
    origin: [0.06, 0.15, 0.7],
    cols: 6,
    rows: 4,
    cellW: 0.48,
    cellH: 0.29,
    winW: 0.38,
    winH: 0.17,
    dark: PANEL,
    lit: PANEL_LIT,
    litRatio: 0.15,
  });

  kit.windows({
    origin: [PODIUM_X1, 0.15, 0.62],
    right: [0, 0, -1],
    cols: 4,
    rows: 4,
    cellW: 0.52,
    cellH: 0.29,
    winW: 0.4,
    winH: 0.17,
    dark: PANEL,
    lit: PANEL_LIT,
    litRatio: 0.15,
  });

  // 10. Second slab tower, set back on the right, joined to the main slab by a recessed strip.
  kit.box(SLAB_X1, REAR_X0, BASE_TOP, 5.25, -1.3, -0.55, JOINT, {
    top: LANDMARK_SNOW,
    faces: 'YZ',
  });
  kit.box(REAR_X0, REAR_X1, BASE_TOP, REAR_TOP, -1.5, -0.25, REAR, { top: LANDMARK_SNOW });
  kit.windows({
    origin: [REAR_X0 + 0.055, 1.45, -0.25],
    cols: REAR_COLS,
    rows: 15,
    cellW: REAR_CELL,
    cellH: 0.265,
    winW: 0.2,
    winH: 0.13,
    dark: WINDOW,
    lit: LIT,
    litRatio: 0.3,
  });
  for (const k of [2, 5]) {
    const x = REAR_X0 + 0.055 + k * REAR_CELL;
    kit.box(x - 0.05, x + 0.05, BASE_TOP, REAR_TOP, -0.25, -0.21, REAR_STRIPE, { faces: 'xXZ' });
  }
  kit.box(REAR_X0, REAR_X0 + 0.1, BASE_TOP, REAR_TOP, -0.25, -0.21, REAR_STRIPE, { faces: 'xXZ' });
  kit.windows({
    origin: [REAR_X1, 1.45, -0.3],
    right: [0, 0, -1],
    cols: 3,
    rows: 15,
    cellW: 0.38,
    cellH: 0.265,
    winW: 0.2,
    winH: 0.13,
    dark: WINDOW,
    lit: LIT,
    litRatio: 0.3,
  });
  kit.box(0.7, 2.5, REAR_TOP, REAR_TOP + 0.25, -1.3, -0.5, ROOF, { top: LANDMARK_SNOW });

  // 11. Detail: two street trees and a street lamp.
  kit.detail(() => {
    for (const x of [0.6, 2.4]) {
      kit.prism(x, 1.3, 0, 0.45, 0.06, 0.05, 5, '#6b4a34', { cap: false });
      kit.blob(x, 0.85, 1.3, 0.4, '#2f6f3e', { top: LANDMARK_SNOW });
    }
    kit.prism(1.5, 1.4, 0, 1.1, 0.03, 0.03, 4, '#3b3b40', { cap: false });
    kit.blob(1.5, 1.15, 1.4, 0.09, '#fff1d6', { glow: 1.6, shade: false, sides: 4 });
  });

  return kit.finish(`landmark:${SLUG}`, opts, 2.75);
};
