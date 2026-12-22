import { LANDMARK_SNOW, LandmarkKit, type LandmarkBuilder, type Vec3 } from '@/scene/landmarks/kit';

export const SLUG = 'dai-hoc-cong-doan';
export const TRIANGLE_BUDGET = 1400;
/** Same strings, same order as the checklist of plan 16 §8 (see the notes for "six" windows). */
export const SIGNATURE: readonly string[] = [
  'yellow walls',
  'purple roof letters TRƯỜNG ĐẠI HỌC CÔNG ĐOÀN with diacritics',
  'light-blue recessed entrance, three bays by three floors',
  'four salmon pillars',
  'blue banner across the entrance',
  'six dark-blue square windows on the top floor',
  'taller left wing with blue glass and a blue poster',
  'red flag on the right',
  'two round trees in front',
];

/** The purple letters on the roof frame (NFC, full diacritics). */
export const ROOF_TEXT = 'TRƯỜNG ĐẠI HỌC CÔNG ĐOÀN';
/** Centre x of the four salmon pillars of the entrance, left to right. */
export const PILLAR_XS: readonly number[] = [0.075, 0.675, 1.275, 1.875];

const YELLOW = '#f2c84b';
const YELLOW_LIGHT = '#f6d56a';
const CORNICE = '#f8dc7c';
const BLUE_GLASS = '#3d6aa6';
const NAVY = '#2f4a6e';
const PORTICO = '#93d6ea';
const SOFFIT = '#e9e4d2';
const DOOR = '#3a2c28';
const PILLAR = '#e9a595';
const BANNER = '#1f4fae';
const BANNER_TEXT = '#ffe36b';
const POSTER = '#2d7fd3';
const STEP = '#9b4b3c';
const ROOF_SIGN = '#6f47b8';
const FRAME = '#4a4a55';
const LATTICE = '#eef0ea';
const AWNING = '#2f8f6b';
const FLAG = '#da251d';
const STAR = '#ffdd00';
const POLE = '#c9ced2';
const TREE = '#3d8b4a';
const TRUNK = '#6b4a34';
const LIT = ['#ffe9b0', '#ffdca0'];
/** A faint warm glow on the yellow facades (as if flood-lit) so they still read yellow at night. */
const WALL_GLOW = 0.14;
/** Extra hill height: the campus is low and wide, so it stands on a 1.5 m snowy hill. */
const LIFT = 1.5;

/** Middle block (4 floors) and its recessed entrance. */
const MID_X0 = -0.75;
const MID_X1 = 2.75;
const MID_H = 2.7;
const MID_FRONT = 0.6;
const PORT_X0 = 0;
const PORT_X1 = 1.95;
const PORT_H = 1.57;
const PORT_BACK = 0.2;
/** Taller left wing (6 floors). */
const WING_X0 = -3.55;
const WING_X1 = -1.35;
const WING_H = 4.6;
const WING_FRONT = 0.75;

export const build: LandmarkBuilder = (opts) => {
  const kit = new LandmarkKit(0xcd69, LIFT);

  /** Flat n-gon facing +Z (logos, the flag star). */
  const disc = (cx: number, cy: number, z: number, r: number, n: number, color: string): void => {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      kit.tri(
        [cx, cy, z],
        [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, z],
        [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, z],
        color,
        { shade: false, glow: 0.3 },
      );
    }
  };
  /** Flat rectangle facing +Z. */
  const panel = (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z: number,
    color: string,
    glow = 0,
  ): void => {
    kit.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], color, {
      glow,
      shade: glow === 0,
    });
  };
  /** Rectangle visible from both sides, in the plane z (flags). */
  const twoSided = (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z: number,
    color: string,
  ): void => {
    const a: Vec3 = [x0, y0, z];
    const b: Vec3 = [x1, y0, z];
    const c: Vec3 = [x1, y1, z];
    const d: Vec3 = [x0, y1, z];
    kit.quad(a, b, c, d, color, { glow: 0.3, shade: false });
    kit.quad(b, a, d, c, color, { glow: 0.3, shade: false });
  };

  // ---------------------------------------------------------------- taller left wing (6 floors)
  kit.box(WING_X0, WING_X1, 0, WING_H, -1.0, WING_FRONT, YELLOW, {
    top: LANDMARK_SNOW,
    glow: WALL_GLOW,
  });
  kit.box(WING_X0 - 0.04, WING_X1 + 0.02, WING_H, WING_H + 0.1, -1.04, WING_FRONT + 0.06, CORNICE, {
    glow: WALL_GLOW,
    top: LANDMARK_SNOW,
  });
  // Big blue glass windows, 3 columns x 6 floors; the poster covers the two lowest on the left.
  kit.windows({
    origin: [WING_X0, 0.6, WING_FRONT],
    cols: 3,
    rows: 6,
    cellW: (WING_X1 - WING_X0) / 3,
    cellH: 0.62,
    winW: 0.5,
    winH: 0.4,
    dark: BLUE_GLASS,
    lit: LIT,
    litRatio: 0.3,
    skip: (col, row) => col === 0 && row < 2,
  });
  // Balcony slabs between the floors: the deep yellow frames of the photo.
  for (let k = 0; k <= 6; k++) {
    const y = 0.56 + k * 0.62;
    kit.box(WING_X0 - 0.03, WING_X1, y - 0.035, y + 0.035, WING_FRONT, WING_FRONT + 0.1, CORNICE, {
      glow: WALL_GLOW,
      faces: 'xYZy',
    });
  }
  // Blue poster in the lower left corner, with five white "lines of text".
  panel(-3.5, -2.82, 0.62, 1.8, WING_FRONT + 0.11, POSTER, 0.25);
  for (let k = 0; k < 5; k++) {
    const y = 0.84 + k * 0.18;
    panel(-3.42, -2.9, y, y + 0.05, WING_FRONT + 0.12, '#f4f7ff', 0.25);
  }
  // Yellow fins between the window columns (deep window reveals).
  for (let k = 1; k < 3; k++) {
    const x = WING_X0 + (k * (WING_X1 - WING_X0)) / 3;
    kit.box(x - 0.04, x + 0.04, 0.56, 4.28, WING_FRONT, WING_FRONT + 0.1, CORNICE, {
      glow: WALL_GLOW,
      faces: 'xXZ',
    });
  }
  // Ground floor: white shutters and an enrolment board.
  panel(-3.5, -2.82, 0.06, 0.48, WING_FRONT + 0.02, '#d9dde0');
  panel(-2.75, -2.1, 0.08, 0.46, WING_FRONT + 0.02, '#2a5fa8', 0.2);
  panel(-2.68, -2.3, 0.14, 0.4, WING_FRONT + 0.03, '#f2f4f8', 0.2);

  // ---------------------------------------------------------- stair tower and set-back block
  kit.box(WING_X1, MID_X0, 0, 3.9, -0.9, 0.5, YELLOW_LIGHT, {
    top: LANDMARK_SNOW,
    glow: WALL_GLOW,
  });
  kit.windows({
    origin: [WING_X1 + 0.12, 0.5, 0.5],
    cols: 2,
    rows: 6,
    cellW: 0.18,
    cellH: 0.55,
    winW: 0.13,
    winH: 0.18,
    dark: '#5a4a3a',
    lit: LIT,
    litRatio: 0.3,
  });
  kit.box(MID_X0, 0.15, 0, 3.62, -1.0, -0.3, YELLOW_LIGHT, {
    top: LANDMARK_SNOW,
    faces: 'XYZ',
    glow: WALL_GLOW,
  });
  kit.windows({
    origin: [MID_X0 + 0.1, 3.22, -0.3],
    cols: 3,
    rows: 1,
    cellW: 0.28,
    cellH: 0.4,
    winW: 0.14,
    winH: 0.16,
    dark: '#5a4a3a',
    lit: LIT,
    litRatio: 0.3,
  });

  // -------------------------------------------------- middle block with the recessed entrance
  kit.box(MID_X0, PORT_X0, 0, MID_H, -1.0, MID_FRONT, YELLOW, { glow: WALL_GLOW });
  kit.box(PORT_X1, MID_X1, 0, MID_H, -1.0, MID_FRONT, YELLOW, { glow: WALL_GLOW });
  kit.box(PORT_X0, PORT_X1, PORT_H, MID_H, -1.0, MID_FRONT, YELLOW, {
    faces: 'zYZy',
    glow: WALL_GLOW,
  });
  kit.box(PORT_X0, PORT_X1, 0, PORT_H, -1.0, PORT_BACK, PORTICO, { faces: 'zZ' });
  // Soffit of the recess (seen from below) and the light ledge on its edge.
  kit.quad(
    [PORT_X0, PORT_H, PORT_BACK],
    [PORT_X1, PORT_H, PORT_BACK],
    [PORT_X1, PORT_H, MID_FRONT],
    [PORT_X0, PORT_H, MID_FRONT],
    SOFFIT,
  );
  kit.box(
    MID_X0 - 0.03,
    MID_X1 + 0.03,
    PORT_H,
    PORT_H + 0.07,
    MID_FRONT,
    MID_FRONT + 0.06,
    CORNICE,
    { faces: 'xXYZy', glow: WALL_GLOW },
  );
  // Roof cornice with snow.
  kit.box(MID_X0 - 0.05, MID_X1 + 0.05, MID_H, MID_H + 0.08, -1.05, MID_FRONT + 0.06, CORNICE, {
    glow: WALL_GLOW,
    top: LANDMARK_SNOW,
  });
  // Purple letters on a roof frame (free-standing letters, no background). Drawn first so the
  // wide text gets its own shelf of the canvas sheet.
  const signX = 1.05;
  const signY = MID_H + 0.36;
  for (const dx of [-1.3, 0, 1.3]) {
    kit.box(signX + dx - 0.02, signX + dx + 0.02, MID_H + 0.08, signY - 0.12, 0.38, 0.42, FRAME, {
      faces: 'xXZ',
    });
  }
  kit.box(signX - 1.6, signX + 1.6, signY - 0.15, signY - 0.12, 0.38, 0.42, FRAME, { faces: 'YZ' });
  kit.text(ROOF_TEXT, {
    center: [signX, signY, 0.44],
    width: 3.4,
    height: 0.42,
    color: ROOF_SIGN,
    stroke: ROOF_SIGN,
    glow: 0.6,
    weight: 800,
    resolution: 298,
  });

  // Six dark-blue square windows on the top floor.
  kit.windows({
    origin: [-0.6, 2.12, MID_FRONT],
    cols: 6,
    rows: 1,
    cellW: 0.53,
    cellH: 0.34,
    winW: 0.32,
    winH: 0.32,
    dark: NAVY,
    lit: LIT,
    litRatio: 0.25,
  });
  // Tall dark windows on both sides of the entrance.
  panel(-0.32, -0.14, 0.45, 1.45, MID_FRONT + 0.012, NAVY);
  panel(2.2, 2.42, 1.0, 1.5, MID_FRONT + 0.012, NAVY);
  panel(2.2, 2.42, 0.3, 0.8, MID_FRONT + 0.012, NAVY);

  // Inside the entrance: 3 bays x 3 floors (doors, windows behind the banner, balcony windows).
  // Rows: [bottom y, cell height, window height] for the doors, the middle and the top floor.
  for (const [y, cellH, winH] of [
    [0.08, 0.5, 0.46],
    [0.62, 0.36, 0.32],
    [1.08, 0.4, 0.36],
  ] as const) {
    kit.windows({
      origin: [0.075, y, PORT_BACK],
      cols: 3,
      rows: 1,
      cellW: 0.6,
      cellH,
      winW: 0.26,
      winH,
      dark: DOOR,
      lit: ['#ffe2a8'],
      litRatio: 0.45,
    });
  }
  for (let i = 0; i < 3; i++) {
    const cx = 0.375 + i * 0.6;
    panel(cx - 0.16, cx + 0.16, 1.08, 1.17, PORT_BACK + 0.03, '#2a2a30'); // balcony rail
  }
  // Four salmon pillars, each with a vertical blue banner.
  for (const x of PILLAR_XS) {
    kit.box(x - 0.075, x + 0.075, 0.08, PORT_H, MID_FRONT - 0.18, MID_FRONT + 0.02, PILLAR, {
      faces: 'xXZ',
    });
    panel(x - 0.055, x + 0.055, 0.14, 0.6, MID_FRONT + 0.035, BANNER, 0.2);
  }
  // Blue banner across the entrance, with the two round logos.
  kit.text('CHÀO MỪNG', {
    center: [(PORT_X0 + PORT_X1) / 2, 0.86, MID_FRONT + 0.04],
    width: PORT_X1 - PORT_X0,
    height: 0.22,
    color: BANNER_TEXT,
    bg: BANNER,
    glow: 0.3,
  });
  disc(PORT_X0 + 0.12, 0.86, MID_FRONT + 0.06, 0.07, 6, '#f4f7ff');
  disc(PORT_X1 - 0.12, 0.86, MID_FRONT + 0.06, 0.07, 6, STAR);
  // Red-brown steps along the whole front.
  kit.box(-0.3, 2.3, 0, 0.08, MID_FRONT, 0.95, STEP, { faces: 'xXYZ' });

  // ----------------------------------------------------------------------- low right wing
  kit.box(MID_X1, 3.55, 0, 1.75, -1.0, 0.45, YELLOW, { top: LANDMARK_SNOW, glow: WALL_GLOW });
  panel(2.82, 3.48, 1.22, 1.55, 0.462, LATTICE);
  kit.windows({
    origin: [2.82, 0.8, 0.45],
    cols: 3,
    rows: 1,
    cellW: 0.22,
    cellH: 0.38,
    winW: 0.17,
    winH: 0.32,
    dark: '#3a4660',
    lit: LIT,
    litRatio: 0.5,
  });
  panel(2.86, 3.3, 0.1, 0.5, 0.462, '#6a3a2a');
  // Green striped awning over the ground-floor window, sloping out.
  kit.quad([2.8, 0.56, 0.75], [3.36, 0.56, 0.75], [3.36, 0.72, 0.46], [2.8, 0.72, 0.46], AWNING);

  // ------------------------------------------------------------------ the big red flag
  kit.prism(3.18, 1.25, 0, 2.05, 0.025, 0.02, 3, POLE, { cap: false });
  twoSided(3.2, 3.58, 1.72, 1.98, 1.25, FLAG);
  disc(3.39, 1.85, 1.262, 0.06, 5, STAR);

  // ------------------------------------------------------- detail (dropped on the low tier)
  kit.detail(() => {
    for (const [x, z, r] of [
      [-0.85, 1.15, 0.58],
      [2.62, 1.2, 0.54],
    ] as const) {
      // A round, leafy crown: one big blob and two smaller ones on its flanks.
      kit.prism(x, z, 0, 0.62, 0.06, 0.05, 5, TRUNK, { cap: false });
      kit.blob(x, 1.1, z, r, TREE, { sides: 7, top: LANDMARK_SNOW });
      kit.blob(x - 0.5 * r, 0.86, z + 0.12, 0.62 * r, TREE, { sides: 5, top: LANDMARK_SNOW });
      kit.blob(x + 0.5 * r, 0.9, z + 0.08, 0.62 * r, TREE, { sides: 5, top: LANDMARK_SNOW });
    }
    // Small red pennants along the drive.
    for (const [x, z] of [
      [2.35, 1.55],
      [2.85, 1.5],
      [3.35, 1.38],
    ] as const) {
      kit.prism(x, z, 0, 0.6, 0.012, 0.012, 3, POLE, { cap: false });
      kit.tri([x, 0.6, z], [x, 0.42, z], [x + 0.2, 0.51, z], FLAG, { glow: 0.3, shade: false });
      kit.tri([x, 0.42, z], [x, 0.6, z], [x + 0.2, 0.51, z], FLAG, { glow: 0.3, shade: false });
    }
    // Globe lamps by the right wing.
    kit.prism(2.95, 0.95, 0, 0.7, 0.015, 0.015, 3, POLE, { cap: false });
    kit.blob(2.95, 0.74, 0.95, 0.06, '#fff1d6', { glow: 1.6, shade: false, sides: 4 });
  });

  return kit.finish(`landmark:${SLUG}`, opts, -2.75);
};
