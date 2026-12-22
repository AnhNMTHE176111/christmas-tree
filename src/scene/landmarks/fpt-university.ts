/**
 * FPT University Hòa Lạc (plan 16 §7): Vo Trong Nghia's administration building as a low-poly
 * miniature, modelled after the owner's aerial photo (assets/inbox/fpt-university.png).
 *
 * The facade is a chequerboard of protruding white precast modules and recessed planted voids.
 * Its stepped silhouette climbs from four floors on the left to a seven-floor peak, drops to a
 * saddle, then rises again in the right wing, whose exposed stair runs diagonally across a recessed
 * grey bay and whose top floors cantilever past the right end. In front: a red-brick plaza with
 * free-standing orange "FPT UNIVERSITY" letters and a row of palms.
 */
import {
  LANDMARK_SNOW,
  LandmarkKit,
  type LandmarkBuilder,
  type LandmarkSlug,
  type Vec3,
} from '@/scene/landmarks/kit';

export const SLUG: LandmarkSlug = 'fpt-university';
export const TRIANGLE_BUDGET = 2200;
/** Same strings, same order as the checklist of plan 16 §7. */
export const SIGNATURE: readonly string[] = [
  'white checkerboard of solid modules and dark voids, offset every floor',
  'a small tree in the voids',
  'stepped silhouette peaking at seven floors on the left',
  'trees and railings on the roof terraces',
  'glass entrance void at ground level',
  'right wing with an exposed zig-zag staircase',
  'orange FPT UNIVERSITY letters on a red-brick plaza',
  'row of palm trees in front',
];

/** Width of one facade module (24 columns span the 7.2 m envelope). */
export const FPT_MODULE = 0.3;
/** Height of one floor. */
export const FPT_FLOOR = 0.31;
/** Floors of the 24 columns, from x = -3.6 to the right (read off the owner's photo). */
export const FPT_HEIGHTS = [
  4, 4, 5, 5, 6, 6, 7, 7, 7, 7, 7, 7, 6, 6, 5, 5, 4, 5, 5, 5, 7, 7, 7, 7,
] as const;
/** Column of the recessed stair bay: checkerboard up to its height, open stair above it. */
export const FPT_STAIR_COLUMN = 19;
/** Floor the stair bay climbs to (the roof of the right wing). */
export const FPT_STAIR_TOP = 7;
/** Lowest floor of each column: the last column of the right wing cantilevers from floor 4. */
export const FPT_BOTTOMS = [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4,
] as const;
/** Two-storey glass entrance void under the peak: columns 8..10, floors 0..1. */
export const FPT_LOBBY = { c0: 8, c1: 10, f0: 0, f1: 1 } as const;

const PANEL = '#f4f5f2';
const VOID = '#33403b';
const VOID_GLASS = '#46555c';
const PLANT = '#4a9152';
const ENTRANCE = '#2c4a55';
const RAIL = '#c9ced2';
const STAIR = '#9aa3a8';
const STAIR_BAY = '#a7aeb3';
const BRICK = '#bf6f55';
const LETTER = '#f26f21';
const LETTER_EDGE = '#b84e12';
const PALM_TRUNK = '#8a7a63';
const PALM_LEAF = '#2f7f48';
const PALM_TOP = '#3c9457';
const TREE = '#2f6f3e';
const TRUNK = '#6b4a34';
const CANOPY = '#c0553f';
const WARM = '#ffdca8';

/** Extra hill height: the building is low and wide, it must rise above the lower half of the tree. */
const LIFT = 2.0;
const SEED = 0xf97;
const PLATE_X = 2.75;

const COLS = FPT_HEIGHTS.length;
/** Back and front of the building core; solid modules protrude from FRONT to MODULE_FRONT. */
const BACK = -0.7;
const FRONT = 0.36;
const MODULE_FRONT = 0.5;

/** Left edge of column c. */
export const fptColumnX = (c: number): number => -3.6 + c * FPT_MODULE;

const heightOf = (c: number): number => FPT_HEIGHTS[c] ?? 0;
const bottomOf = (c: number): number => FPT_BOTTOMS[c] ?? 0;
const isStair = (c: number): boolean => c === FPT_STAIR_COLUMN;
const isLobby = (c: number, f: number): boolean =>
  c >= FPT_LOBBY.c0 && c <= FPT_LOBBY.c1 && f >= FPT_LOBBY.f0 && f <= FPT_LOBBY.f1;

/** What fills the facade cell (column c, floor f): a protruding module, a planted void, or nothing. */
export function fptCellKind(c: number, f: number): 'solid' | 'void' | null {
  if (c < 0 || c >= COLS || f < bottomOf(c) || f >= heightOf(c) || isLobby(c, f)) return null;
  return (c + f) % 2 === 1 ? 'solid' : 'void';
}

/** Every facade cell [column, floor], split into solid modules and voids. */
export function fptCells(): { solid: [number, number][]; void: [number, number][] } {
  const solid: [number, number][] = [];
  const voids: [number, number][] = [];
  for (let c = 0; c < COLS; c++) {
    for (let f = 0; f < FPT_STAIR_TOP; f++) {
      const kind = fptCellKind(c, f);
      if (kind === 'solid') solid.push([c, f]);
      else if (kind === 'void') voids.push([c, f]);
    }
  }
  return { solid, void: voids };
}

/** Parts of [lo, hi] not covered by [cutLo, cutHi]. */
function exposed(lo: number, hi: number, cutLo: number, cutHi: number): [number, number][] {
  if (cutHi <= lo || cutLo >= hi || cutHi <= cutLo) return [[lo, hi]];
  const parts: [number, number][] = [];
  if (cutLo > lo) parts.push([lo, cutLo]);
  if (cutHi < hi) parts.push([cutHi, hi]);
  return parts;
}

interface Cluster {
  c0: number;
  c1: number;
  h: number;
  b: number;
}

/** Runs of neighbouring columns with the same height and bottom (one core box each). */
function clusters(): Cluster[] {
  const out: Cluster[] = [];
  for (let c = 0; c < COLS; c++) {
    const last = out[out.length - 1];
    if (last && last.h === heightOf(c) && last.b === bottomOf(c)) last.c1 = c;
    else out.push({ c0: c, c1: c, h: heightOf(c), b: bottomOf(c) });
  }
  return out;
}

/** Leaf that is visible from above and below (2 faces x 2 triangles). */
function leaf(kit: LandmarkKit, base: Vec3, tip: Vec3, width: number, color: string): void {
  const dx = tip[0] - base[0];
  const dz = tip[2] - base[2];
  const len = Math.hypot(dx, dz) || 1;
  const px = (-dz / len) * width;
  const pz = (dx / len) * width;
  const mx = base[0] + dx * 0.45;
  const mz = base[2] + dz * 0.45;
  const my = Math.max(base[1], tip[1]) + 0.04;
  const left: Vec3 = [mx - px, my, mz - pz];
  const right: Vec3 = [mx + px, my, mz + pz];
  kit.quad(base, right, tip, left, color);
  kit.quad(base, left, tip, right, color);
}

/** Palm: thin trunk and a star of drooping fronds (8 + 6 x 4 triangles). */
function palm(kit: LandmarkKit, x: number, z: number, h: number, turn: number): void {
  kit.prism(x, z, 0, h, 0.045, 0.032, 4, PALM_TRUNK, { cap: false });
  const crown: Vec3 = [x, h, z];
  for (let i = 0; i < 6; i++) {
    const a = turn + (i / 6) * Math.PI * 2;
    const reach = i % 2 === 0 ? 0.34 : 0.28;
    const tip: Vec3 = [x + Math.sin(a) * reach, h - 0.14, z + Math.cos(a) * reach];
    leaf(kit, crown, tip, 0.06, i % 2 === 0 ? PALM_LEAF : PALM_TOP);
  }
}

export const build: LandmarkBuilder = (opts) => {
  const kit = new LandmarkKit(SEED, LIFT);
  const M = FPT_MODULE;
  const F = FPT_FLOOR;
  const runs = clusters();

  // 1. Core of each run of equal columns: dark front (the depth of the voids), snowy roof, back,
  //    exposed parts of the side walls, and the underside of the cantilever.
  for (const run of runs) {
    const x0 = fptColumnX(run.c0);
    const x1 = fptColumnX(run.c1 + 1);
    const y0 = run.b * F;
    const y1 = run.h * F;
    kit.box(x0, x1, y0, y1, BACK, FRONT, PANEL, {
      faces: run.b > 0 ? 'zYy' : 'zY',
      top: LANDMARK_SNOW,
    });
    kit.quad([x0, y0, FRONT], [x1, y0, FRONT], [x1, y1, FRONT], [x0, y1, FRONT], VOID);
    for (const [nc, xs, side] of [
      [run.c0 - 1, x0, -1],
      [run.c1 + 1, x1, 1],
    ] as const) {
      for (const [lo, hi] of exposed(run.b, run.h, bottomOf(nc), heightOf(nc))) {
        const a = lo * F;
        const b = hi * F;
        if (side < 0) kit.quad([xs, a, BACK], [xs, a, FRONT], [xs, b, FRONT], [xs, b, BACK], PANEL);
        else kit.quad([xs, a, FRONT], [xs, a, BACK], [xs, b, BACK], [xs, b, FRONT], PANEL);
      }
    }
  }

  // 2. Protruding solid modules (bottom kept: the hill puts the camera below most floors).
  const cells = fptCells();
  for (const [c, f] of cells.solid) {
    const x = fptColumnX(c);
    kit.box(x, x + M, f * F, (f + 1) * F, FRONT, MODULE_FRONT, PANEL, {
      faces: 'xXYyZ',
      top: LANDMARK_SNOW,
    });
  }

  // 3. Voids: glass at the back of each balcony (a share of it lit) and a thin balcony rail.
  kit.windows({
    origin: [fptColumnX(0), 0, FRONT],
    cols: COLS,
    rows: FPT_STAIR_TOP,
    cellW: M,
    cellH: F,
    winW: 0.22,
    winH: 0.23,
    dark: VOID_GLASS,
    lit: ['#ffd9a0', '#ffe6bf'],
    litRatio: 0.3,
    skip: (c, f) => fptCellKind(c, f) !== 'void',
  });
  for (const [c, f] of cells.void) {
    const x = fptColumnX(c);
    const y = f * F;
    const z = MODULE_FRONT - 0.04;
    kit.quad(
      [x + 0.02, y, z],
      [x + M - 0.02, y, z],
      [x + M - 0.02, y + 0.07, z],
      [x + 0.02, y + 0.07, z],
      RAIL,
    );
  }

  // 4. A small tree in every void (detail).
  kit.detail(() => {
    for (const [c, f] of cells.void) {
      const cx = fptColumnX(c) + (c % 2 === 0 ? 0.1 : M - 0.1);
      const y = f * F;
      const z = FRONT + 0.06;
      kit.quad(
        [cx - 0.085, y + 0.05, z],
        [cx + 0.085, y + 0.05, z],
        [cx + 0.05, y + 0.2, z],
        [cx - 0.055, y + 0.17, z],
        PLANT,
      );
    }
  });

  // 5. Glass entrance void, two floors high, under the peak: pilotis, warm hall, red canopy.
  const lx0 = fptColumnX(FPT_LOBBY.c0);
  const lx1 = fptColumnX(FPT_LOBBY.c1 + 1);
  const ly1 = (FPT_LOBBY.f1 + 1) * F;
  kit.quad(
    [lx0, 0, FRONT + 0.01],
    [lx1, 0, FRONT + 0.01],
    [lx1, ly1, FRONT + 0.01],
    [lx0, ly1, FRONT + 0.01],
    ENTRANCE,
  );
  kit.quad(
    [lx0 + 0.05, 0.02, FRONT + 0.02],
    [lx1 - 0.05, 0.02, FRONT + 0.02],
    [lx1 - 0.05, 0.3, FRONT + 0.02],
    [lx0 + 0.05, 0.3, FRONT + 0.02],
    WARM,
    { glow: 0.6, shade: false },
  );
  kit.box(lx0 + 0.1, lx1 - 0.1, 0.3, 0.34, FRONT + 0.02, FRONT + 0.16, CANOPY, { faces: 'xXYyZ' });
  for (const x of [lx0, (lx0 + lx1) / 2, lx1]) {
    kit.box(x - 0.025, x + 0.025, 0, ly1, FRONT + 0.03, MODULE_FRONT - 0.02, PANEL, {
      faces: 'xXZ',
    });
  }

  // 6. Roof terraces: a rail along the front edge of every roof, a tree every two columns (detail).
  for (const run of runs) {
    const y = run.h * F;
    kit.box(
      fptColumnX(run.c0),
      fptColumnX(run.c1 + 1),
      y,
      y + 0.06,
      FRONT - 0.06,
      FRONT - 0.02,
      RAIL,
      {
        faces: 'ZY',
      },
    );
  }
  kit.detail(() => {
    for (let c = 0; c < COLS; c += 2) {
      if (isStair(c)) continue;
      const x = fptColumnX(c) + (heightOf(c + 1) === heightOf(c) ? M : M * 0.5);
      const y = heightOf(c) * F;
      const z = -0.05 - (c % 4) * 0.05;
      kit.prism(x, z, y, y + 0.15, 0.022, 0.018, 3, TRUNK, { cap: false });
      kit.blob(x, y + 0.24, z, 0.115, PLANT, { sides: 4, top: LANDMARK_SNOW });
    }
  });

  // 7. Right wing: a recessed grey stair bay rises from the lower roof to the top roof, between the
  //    five-floor part and the seven-floor block. The exposed stair zig-zags up its front: the upper
  //    flight runs down to the right as in the photo, the lower one back to the left. White stringers,
  //    a light guard band, a landing, a white roof beam and a corner post.
  const sc = FPT_STAIR_COLUMN;
  const sx0 = fptColumnX(sc);
  const sx1 = fptColumnX(sc + 1);
  const sb = heightOf(sc) * F;
  const st = FPT_STAIR_TOP * F;
  const mid = (sb + st) / 2;
  const bayFront = -0.22;
  kit.box(sx0, sx1, sb, st, BACK, bayFront, STAIR_BAY, { faces: 'xYZ', top: LANDMARK_SNOW });
  const zs = bayFront + 0.14;
  const t = 0.07;
  // [x left, y at left, x right, y at right]
  const flights: [number, number, number, number][] = [
    [sx0 + 0.02, st, sx1 - 0.04, mid],
    [sx0 + 0.02, sb, sx1 - 0.04, mid],
  ];
  for (const [xa, ya, xb, yb] of flights) {
    kit.quad([xa, ya - t, zs], [xb, yb - t, zs], [xb, yb, zs], [xa, ya, zs], PANEL);
    kit.quad([xa, ya, zs], [xb, yb, zs], [xb, yb, bayFront], [xa, ya, bayFront], STAIR);
    kit.quad(
      [xa, ya - t, bayFront],
      [xb, yb - t, bayFront],
      [xb, yb - t, zs],
      [xa, ya - t, zs],
      STAIR,
    );
    kit.quad(
      [xa, ya, zs + 0.01],
      [xb, yb, zs + 0.01],
      [xb, yb + 0.07, zs + 0.01],
      [xa, ya + 0.07, zs + 0.01],
      RAIL,
    );
  }
  kit.box(sx1 - 0.1, sx1, mid - t, mid, bayFront, zs, PANEL, { faces: 'xYyZ' });
  kit.box(sx0, sx1, st, st + 0.06, bayFront - 0.1, zs + 0.04, PANEL, {
    faces: 'xYyZ',
    top: LANDMARK_SNOW,
  });
  kit.box(sx0, sx0 + 0.04, sb, st, zs - 0.04, zs + 0.04, PANEL, { faces: 'xXZ' });

  // 8. Red-brick plaza: a thin slab, so its front edge still shows from below the hill top.
  kit.box(-3.45, 0.6, 0, 0.06, 0.55, 1.55, BRICK, { faces: 'xXYZ' });
  kit.box(-3.5, -1.2, 0.06, 0.09, 1.16, 1.28, '#8c8f93', { faces: 'xXYZ' });

  // 9. Free-standing orange letters, left of the tree so they stay visible.
  kit.text('FPT UNIVERSITY', {
    center: [-2.35, 0.22, 1.22],
    width: 2.3,
    height: 0.4,
    color: LETTER,
    stroke: LETTER_EDGE,
    glow: 0.7,
    resolution: 380,
  });

  // 10. Row of palms between the letters and the building. They are a signature feature, so they
  //     stay on the low tier (core); the round trees in front of the right wing are detail.
  const palms: [number, number, number][] = [
    [-2.6, 0.78, 1.0],
    [-2.05, 0.72, 1.12],
    [-1.5, 0.8, 1.05],
    [-0.15, 0.74, 1.12],
    [0.4, 0.8, 0.98],
    [0.95, 0.72, 1.08],
  ];
  palms.forEach(([x, z, h], i) => palm(kit, x, z, h, i * 0.7));
  kit.detail(() => {
    for (const [x, z, r] of [
      [1.5, 0.85, 0.26],
      [2.35, 0.8, 0.3],
      [3.2, 0.75, 0.25],
    ] as const) {
      kit.prism(x, z, 0, 0.3, 0.04, 0.03, 3, TRUNK, { cap: false });
      kit.blob(x, 0.3 + r * 0.8, z, r, TREE, { sides: 5, top: LANDMARK_SNOW });
    }
  });

  return kit.finish(`landmark:${SLUG}`, opts, PLATE_X);
};
