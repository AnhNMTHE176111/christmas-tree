/**
 * Homestay room on Lạc Long Quân (plan 16, §10): a corner-cutaway "dollhouse" miniature of the
 * owner's photo. Only the floor, the back wall and the left wall exist; the room corner points away
 * from the viewer and both walls open towards the tree, like the camera angle of the photo.
 *
 * Room frame (`kit.push(ROOM.x, 0, ROOM.z, ROOM.yaw)`): the origin is the room corner on the top of
 * the mound, u = x runs along the back wall (to the right, towards the viewer), w = z runs along
 * the left wall (towards the viewer), y is up. The floor is a thin charcoal slab (its edge is what
 * the phone sees of it); the furniture stands on it. The bathroom nook sits behind the arch of the
 * left wall (u < 0) and is cut open at the front too, so its glass blocks and tub stay visible.
 */
import {
  LANDMARK_SNOW,
  LandmarkKit,
  type BoxOptions,
  type FaceOptions,
  type LandmarkBuilder,
  type PrismOptions,
  type Vec3,
} from '@/scene/landmarks/kit';

export const SLUG = 'homestay';
export const TRIANGLE_BUDGET = 1200;
/** Same strings, same order as the checklist of §10 in plan 16. */
export const SIGNATURE: readonly string[] = [
  'burnt-orange walls',
  'dark ceiling cove with a warm LED strip',
  'white bed with an orange knit throw',
  'white pillows and patterned cushions',
  'black headboard with a ledge',
  'two round wall sconces',
  'abstract art above the bed',
  'black arched doorway on the left wall',
  'glowing glass-block window and white bathtub behind the arch',
  'pampas grass in a white vase',
  'charcoal floor',
];

const LIFT = 2.4;
const SEED = 0x4057;
const PLATE_X = -2.75;

/**
 * The room frame and its floor. The floor is the back x left rectangle with its front-right corner
 * cut so that it fits the top of the snowy mound.
 */
export const ROOM = {
  x: 0.2,
  z: -1.7,
  yaw: -35,
  back: 3.6,
  left: 2.6,
  height: 2.7,
  /** Floor polygon as (u, w) pairs in the room frame. */
  floor: [
    [0, 0],
    [0, 2.6],
    [2.4, 2.6],
    [3.6, 1.8],
    [3.6, 0],
  ] as const,
} as const;

const WALL = '#b5532e';
const WALL_WASH = '#d9713f';
const WALL_BACK = '#8f3f22';
const FLOOR = '#38383b';
const COVE = '#2a211d';
const LED = '#ffcf8a';
const BLACK = '#141414';
const PLATFORM = '#1c1c1e';
const DUVET = '#f3f0ea';
const PILLOW = '#faf8f3';
const THROW = '#c5622c';
const THROW_RIB = '#a94f22';
const CUSHION_A = '#d9772f';
const CUSHION_B = '#efe6d6';
const CUSHION_BLUE = '#7fa6bd';
const ART_BG = '#e9e2d5';
const ART_INK = '#1a1a1a';
const ART_CLAY = '#c8643a';
const SCONCE = '#4a3024';
const SCONCE_GLOW = '#ffb066';
const NOOK_FLOOR = '#cfc6b8';
const NOOK_WALL = '#e6ddd0';
const TUB = '#f2efe9';
const TUB_INSIDE = '#dfe6ea';
const GLASS_BLOCK = '#cfe8f0';
const GLASS_FRAME = '#9fb8c2';
const FROSTED = '#eef6f8';
const AC = '#f2f2f2';
const VASE = '#dfe9f0';
const PAMPAS = '#d9c7a0';
const STALK = '#bfa77a';

const H = ROOM.height;
/** Wall thickness. */
const T = 0.1;
/** Thickness of the floor slab: the furniture frame starts on top of it. */
const FT = 0.08;
/** Arch on the left wall: w range, height of the straight jambs, radius of the half circle. */
const ARCH_W0 = 1.2;
const ARCH_W1 = 2.4;
const ARCH_JAMB = 1.48;
const ARCH_R = (ARCH_W1 - ARCH_W0) / 2;
const ARCH_WC = (ARCH_W0 + ARCH_W1) / 2;
const ARCH_SEGMENTS = 8;
const ARCH_BORDER = 0.08;
/** Bathroom nook behind the arch (u < 0); its front side is a low parapet. */
const NOOK_U = -0.8;
const NOOK_W0 = 0.45;
const NOOK_W1 = 2.5;
const PARAPET = 0.62;
/** Ceiling cove: dark moulding, LED band above it, ceiling lip with a lit underside. */
const MOULD_Y0 = 2.3;
const MOULD_Y1 = 2.45;
const LIP_Y0 = 2.62;
const LIP_DEPTH = 0.42;
/** Inner walls are lit from inside: a little self-light makes the room read "warm and on". */
// Integration (track A): 0.22 → 0.4, the room read too dark at night from the phone camera.
const ROOM_GLOW: FaceOptions = { glow: 0.4 };

type P2 = readonly [number, number];

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Convex polygon as a fan, wound so that its normal points along `n` (in the current frame). */
function poly(
  kit: LandmarkKit,
  n: Vec3,
  pts: readonly Vec3[],
  color: string,
  o: FaceOptions = {},
): void {
  const [p0, p1, p2] = pts;
  if (!p0 || !p1 || !p2) return;
  const flip = dot(cross(sub(p1, p0), sub(p2, p0)), n) < 0;
  const list = flip ? [...pts].reverse() : pts;
  const first = list[0] ?? p0;
  for (let i = 1; i + 1 < list.length; i++) {
    const b = list[i];
    const c = list[i + 1];
    if (b && c) kit.tri(first, b, c, color, o);
  }
}

/** Both faces of a thin vertical blade in the plane z = const (stalks, plumes). */
function blade(kit: LandmarkKit, pts: readonly Vec3[], color: string, o: FaceOptions = {}): void {
  poly(kit, [0, 0, 1], pts, color, o);
  poly(kit, [0, 0, -1], pts, color, o);
}

/** Rectangle on the plane w = `w`, facing +w (back wall decor). */
function onBack(
  kit: LandmarkKit,
  w: number,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  color: string,
  o: FaceOptions = {},
): void {
  kit.quad([u0, y0, w], [u1, y0, w], [u1, y1, w], [u0, y1, w], color, o);
}

/** Rectangle on the plane u = `u`, facing +u (left wall decor). */
function onLeft(
  kit: LandmarkKit,
  u: number,
  w0: number,
  w1: number,
  y0: number,
  y1: number,
  color: string,
  o: FaceOptions = {},
): void {
  kit.quad([u, y0, w1], [u, y0, w0], [u, y1, w0], [u, y1, w1], color, o);
}

/** Disc (or a sector of one) on the plane w = `w`, facing +w. */
function disc(
  kit: LandmarkKit,
  u: number,
  y: number,
  r: number,
  w: number,
  color: string,
  o: FaceOptions = {},
  n = 12,
  from = 0,
  to = Math.PI * 2,
): void {
  const step = (to - from) / n;
  for (let i = 0; i < n; i++) {
    const a = from + i * step;
    const b = a + step;
    kit.tri(
      [u, y, w],
      [u + r * Math.cos(a), y + r * Math.sin(a), w],
      [u + r * Math.cos(b), y + r * Math.sin(b), w],
      color,
      o,
    );
  }
}

/** Soft box: a box whose top front edge is bevelled (pillows, cushions). Faces +w. */
function softBox(
  kit: LandmarkKit,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  w0: number,
  w1: number,
  bevel: number,
  color: string,
  o: FaceOptions = {},
): void {
  const yb = y1 - bevel;
  const wb = w1 - bevel;
  onBack(kit, w1, u0, u1, y0, yb, color, o);
  poly(
    kit,
    [0, 1, 1],
    [
      [u0, yb, w1],
      [u1, yb, w1],
      [u1, y1, wb],
      [u0, y1, wb],
    ],
    color,
    o,
  );
  poly(
    kit,
    [0, 1, 0],
    [
      [u0, y1, wb],
      [u1, y1, wb],
      [u1, y1, w0],
      [u0, y1, w0],
    ],
    color,
    o,
  );
  for (const [u, s] of [
    [u0, -1],
    [u1, 1],
  ] as const) {
    poly(
      kit,
      [s, 0, 0],
      [
        [u, y0, w0],
        [u, y0, w1],
        [u, yb, w1],
        [u, y1, wb],
        [u, y1, w0],
      ],
      color,
      o,
    );
  }
}

/** Point of the arch outline (half circle over the jambs) at step i of ARCH_SEGMENTS, radius r. */
function archPoint(i: number, r: number): P2 {
  const a = (Math.PI * i) / ARCH_SEGMENTS;
  return [ARCH_WC + r * Math.cos(a), ARCH_JAMB + r * Math.sin(a)];
}

/** Room frame (u, w) to the landmark frame (x, z). */
export function roomToLocal(u: number, w: number): P2 {
  const c = Math.cos((ROOM.yaw * Math.PI) / 180);
  const s = Math.sin((ROOM.yaw * Math.PI) / 180);
  return [ROOM.x + u * c + w * s, ROOM.z - u * s + w * c];
}

function floorAndWalls(kit: LandmarkKit): void {
  // 1. Charcoal floor slab: top face plus the three cut edges that face the viewer.
  const floor = ROOM.floor;
  poly(
    kit,
    [0, 1, 0],
    floor.map(([u, w]): Vec3 => [u, FT, w]),
    FLOOR,
  );
  for (let i = 1; i + 1 < floor.length; i++) {
    const a = floor[i];
    const b = floor[i + 1];
    if (!a || !b) continue;
    const du = b[0] - a[0];
    const dw = b[1] - a[1];
    // Outward normal: the room corner (0, 0) is inside, so point away from it.
    const sign = dw * a[0] - du * a[1] > 0 ? 1 : -1;
    poly(
      kit,
      [dw * sign, 0, -du * sign],
      [
        [a[0], 0, a[1]],
        [b[0], 0, b[1]],
        [b[0], FT, b[1]],
        [a[0], FT, a[1]],
      ],
      FLOOR,
    );
  }

  // 2. Back wall (w in [-T, 0]); the inner face is lit, the outside is darker.
  kit.box(-T, ROOM.back, 0, H, -T, 0, WALL, { faces: 'Z', ...ROOM_GLOW });
  kit.box(-T, ROOM.back, 0, H, -T, 0, WALL_BACK, { faces: 'xXzY', top: LANDMARK_SNOW });

  // 3. Left wall (u in [-T, 0]) with the arched doorway: two piers, the wall over the arch.
  onLeft(kit, 0, 0, ARCH_W0, 0, H, WALL, ROOM_GLOW);
  onLeft(kit, 0, ARCH_W1, ROOM.left, 0, H, WALL, ROOM_GLOW);
  for (let i = 0; i < ARCH_SEGMENTS; i++) {
    const [wa, ya] = archPoint(i, ARCH_R);
    const [wb, yb] = archPoint(i + 1, ARCH_R);
    poly(
      kit,
      [1, 0, 0],
      [
        [0, ya, wa],
        [0, yb, wb],
        [0, H, wb],
        [0, H, wa],
      ],
      WALL,
      ROOM_GLOW,
    );
    // Black reveal (soffit) of the arch through the wall thickness, facing the arch centre.
    poly(
      kit,
      [0, ARCH_JAMB - (ya + yb) / 2, ARCH_WC - (wa + wb) / 2],
      [
        [0, ya, wa],
        [-T, ya, wa],
        [-T, yb, wb],
        [0, yb, wb],
      ],
      BLACK,
    );
    // Black frame around the opening, slightly proud of the wall.
    const [wc, yc] = archPoint(i, ARCH_R + ARCH_BORDER);
    const [wd, yd] = archPoint(i + 1, ARCH_R + ARCH_BORDER);
    poly(
      kit,
      [1, 0, 0],
      [
        [0.012, ya, wa],
        [0.012, yb, wb],
        [0.012, yd, wd],
        [0.012, yc, wc],
      ],
      BLACK,
    );
  }
  // Jambs: reveal faces, frame bands, threshold.
  onBack(kit, ARCH_W0, -T, 0, 0, ARCH_JAMB, BLACK);
  poly(
    kit,
    [0, 0, -1],
    [
      [0, 0, ARCH_W1],
      [-T, 0, ARCH_W1],
      [-T, ARCH_JAMB, ARCH_W1],
      [0, ARCH_JAMB, ARCH_W1],
    ],
    BLACK,
  );
  onLeft(kit, 0.012, ARCH_W0 - ARCH_BORDER, ARCH_W0, FT, ARCH_JAMB, BLACK);
  onLeft(kit, 0.012, ARCH_W1, ARCH_W1 + ARCH_BORDER, FT, ARCH_JAMB, BLACK);
  kit.box(-T, 0, 0, FT, ARCH_W0, ARCH_W1, BLACK, { faces: 'Y' });
  // Outside of the left wall where the nook does not cover it, the cut edge, the snow cap.
  kit.box(-T, 0, 0, H, 0, NOOK_W0 - T, WALL_BACK, { faces: 'x' });
  kit.box(-T, 0, 0, H, 0, ROOM.left, WALL_BACK, { faces: 'ZY', top: LANDMARK_SNOW });
}

function nook(kit: LandmarkKit): void {
  // 4. Bathroom nook behind the arch: floor, side wall, low parapet at the front (cut away like
  //    the room), glass-block end wall with a frosted transom, white bathtub.
  kit.box(NOOK_U, -T, 0, FT, NOOK_W0, NOOK_W1, NOOK_FLOOR, { faces: 'Y', ...ROOM_GLOW });
  kit.box(NOOK_U, -T, 0, H, NOOK_W0 - T, NOOK_W0, NOOK_WALL, { faces: 'Z', ...ROOM_GLOW });
  kit.box(NOOK_U, -T, 0, H, NOOK_W0 - T, NOOK_W0, WALL_BACK, {
    faces: 'zY',
    top: LANDMARK_SNOW,
  });
  kit.box(NOOK_U, -T, 0, PARAPET, NOOK_W1, NOOK_W1 + T, NOOK_WALL, { faces: 'z', ...ROOM_GLOW });
  kit.box(NOOK_U, -T, 0, PARAPET, NOOK_W1, NOOK_W1 + T, WALL_BACK, {
    faces: 'ZY',
    top: LANDMARK_SNOW,
  });
  kit.box(NOOK_U - T, NOOK_U, 0, H, NOOK_W0 - T, NOOK_W1 + T, WALL_BACK, {
    faces: 'xzZY',
    top: LANDMARK_SNOW,
  });
  onLeft(kit, NOOK_U, NOOK_W0, NOOK_W1, 0, H, GLASS_FRAME, { glow: 0.35 });
  kit.windows({
    origin: [NOOK_U, 0.62, NOOK_W1 - 0.03],
    right: [0, 0, -1],
    cols: 7,
    rows: 5,
    cellW: 0.282,
    cellH: 0.28,
    winW: 0.25,
    winH: 0.25,
    dark: null,
    lit: [GLASS_BLOCK],
    litRatio: 1,
    glow: 0.8,
  });
  onLeft(kit, NOOK_U + 0.012, NOOK_W0, NOOK_W1, 2.02, 2.1, BLACK);
  onLeft(kit, NOOK_U + 0.012, NOOK_W0 + 0.05, NOOK_W1 - 0.05, 2.1, 2.5, FROSTED, {
    glow: 0.9,
    shade: false,
  });
  // Bathtub against the glass wall, with a pale basin on top.
  const tubTop = FT + 0.46;
  kit.box(NOOK_U + 0.06, -0.24, FT, tubTop, 0.95, NOOK_W1 - 0.06, TUB, { glow: 0.25 });
  kit.quad(
    [NOOK_U + 0.13, tubTop + 0.005, NOOK_W1 - 0.14],
    [-0.31, tubTop + 0.005, NOOK_W1 - 0.14],
    [-0.31, tubTop + 0.005, 1.03],
    [NOOK_U + 0.13, tubTop + 0.005, 1.03],
    TUB_INSIDE,
    { glow: 0.3 },
  );
}

function cove(kit: LandmarkKit): void {
  // 5. Dark moulding along the top of both walls, a warm LED band above it, then the ceiling lip
  //    whose underside is lit by the hidden strip (seen from below, as in the photo).
  const ledFace: FaceOptions = { glow: 1.4, shade: false };
  const lipFace: BoxOptions = { faces: 'y', glow: 1.1, shade: false };
  // Back wall.
  kit.box(0, ROOM.back, MOULD_Y0, MOULD_Y1, 0, 0.08, COVE, { faces: 'XyZ' });
  onBack(kit, 0.015, 0, ROOM.back, MOULD_Y1, LIP_Y0, LED, ledFace);
  kit.box(0, ROOM.back, LIP_Y0, H, 0, LIP_DEPTH, LED, lipFace);
  kit.box(0, ROOM.back, LIP_Y0, H, 0, LIP_DEPTH, COVE, { faces: 'XZY', top: LANDMARK_SNOW });
  // Left wall.
  kit.box(0, 0.08, MOULD_Y0, MOULD_Y1, 0.08, ROOM.left, COVE, { faces: 'XyZ' });
  onLeft(kit, 0.015, 0.015, ROOM.left, MOULD_Y1, LIP_Y0, LED, ledFace);
  kit.box(0, LIP_DEPTH, LIP_Y0, H, LIP_DEPTH, ROOM.left, LED, lipFace);
  kit.box(0, LIP_DEPTH, LIP_Y0, H, LIP_DEPTH, ROOM.left, COVE, {
    faces: 'XZY',
    top: LANDMARK_SNOW,
  });
}

/** Everything below is drawn in the furniture frame: y = 0 is the top of the floor slab. */
function bed(kit: LandmarkKit): void {
  // 6. Bed: black platform, white duvet, orange knit throw laid diagonally over the foot.
  const u0 = 0.9;
  const u1 = 2.9;
  const foot = 2.22;
  kit.box(u0, u1, 0, 0.24, 0.07, foot + 0.03, PLATFORM);
  kit.box(u0 + 0.03, u1 - 0.03, 0.24, 0.62, 0.08, foot, DUVET, { glow: 0.35 });
  const ty = 0.632;
  const l = u0 + 0.015;
  const r = u1 - 0.015;
  const f = foot + 0.015;
  poly(
    kit,
    [0, 1, 0],
    [
      [l, ty, 1.05],
      [r, ty, 1.62],
      [r, ty, f],
      [u0 + 0.9, ty, f],
      [l, ty, 1.66],
    ],
    THROW,
  );
  poly(
    kit,
    [-1, 0, 0],
    [
      [l, ty, 1.05],
      [l, ty, 1.66],
      [l, 0.3, 1.7],
      [l, 0.3, 1.08],
    ],
    THROW,
  );
  poly(
    kit,
    [0, 0, 1],
    [
      [u0 + 0.9, ty, f],
      [r, ty, f],
      [r, 0.3, f],
      [u0 + 1.0, 0.36, f],
    ],
    THROW,
  );
  poly(
    kit,
    [1, 0, 0],
    [
      [r, ty, 1.62],
      [r, ty, f],
      [r, 0.3, f],
      [r, 0.3, 1.66],
    ],
    THROW,
  );
  // Knit ribs along the throw.
  for (const k of [0.22, 0.5, 0.78]) {
    const a = 1.05 + 0.61 * k;
    const b = 1.62 + (f - 1.62) * k;
    poly(
      kit,
      [0, 1, 0],
      [
        [l, ty + 0.004, a - 0.035],
        [r, ty + 0.004, b - 0.035],
        [r, ty + 0.004, b],
        [l, ty + 0.004, a],
      ],
      THROW_RIB,
    );
  }

  // 7. Two white pillows against the headboard, two patterned cushions standing in front.
  softBox(kit, 1.0, 1.86, 0.62, 0.9, 0.12, 0.46, 0.07, PILLOW, { glow: 0.35 });
  softBox(kit, 1.94, 2.8, 0.62, 0.9, 0.12, 0.46, 0.07, PILLOW, { glow: 0.35 });
  for (const c of [1.56, 2.02]) {
    softBox(kit, c - 0.22, c + 0.22, 0.62, 1.02, 0.46, 0.58, 0.05, CUSHION_B, { glow: 0.12 });
    const w = 0.585;
    onBack(kit, w, c - 0.16, c - 0.02, 0.68, 0.86, CUSHION_A, { glow: 0.08 });
    onBack(kit, w, c + 0.03, c + 0.17, 0.72, 0.9, BLACK);
    onBack(kit, w, c - 0.2, c + 0.2, 0.91, 0.94, CUSHION_BLUE);
    onBack(kit, w, c - 0.2, c + 0.2, 0.645, 0.665, CUSHION_BLUE);
  }

  // 8. Black headboard panel along the whole wall, a ledge on top, two floating night stands
  //    with a warm light strip underneath.
  kit.box(0, ROOM.back, 0, 1.0, 0, 0.07, BLACK, { faces: 'XYZ' });
  kit.box(0, ROOM.back, 1.0, 1.06, 0, 0.26, BLACK, { faces: 'XYZy' });
  for (const [a, b] of [
    [0.05, 0.82],
    [2.98, 3.55],
  ] as const) {
    kit.box(a, b, 0.48, 0.76, 0.07, 0.42, BLACK, { faces: 'xXYZ' });
    kit.box(a, b, 0.48, 0.76, 0.07, 0.42, LED, { faces: 'y', glow: 0.9, shade: false });
  }
}

function wallDecor(kit: LandmarkKit): void {
  // 9. Abstract art above the bed: black frame, cream ground, black and clay shapes.
  const a0 = 1.1;
  const a1 = 1.7;
  const b0 = 1.32;
  const b1 = 2.12;
  onBack(kit, 0.015, a0, a1, b0, b1, BLACK);
  onBack(kit, 0.025, a0 + 0.025, a1 - 0.025, b0 + 0.025, b1 - 0.025, ART_BG, { glow: 0.15 });
  const w = 0.035;
  const cu = (a0 + a1) / 2;
  disc(kit, a0 + 0.025, b1 - 0.025, 0.17, w, ART_INK, {}, 4, -Math.PI / 2, 0); // top-left quarter
  onBack(kit, w, a1 - 0.2, a1 - 0.03, b1 - 0.36, b1 - 0.03, ART_CLAY); // top-right block
  disc(kit, a1 - 0.115, b1 - 0.1, 0.045, w + 0.005, ART_BG, {}, 6); // dot in the block
  onBack(kit, w, cu - 0.12, cu - 0.04, b1 - 0.48, b1 - 0.1, ART_INK); // middle bar
  disc(kit, cu, b0 + 0.34, 0.15, w, ART_INK, {}, 6, Math.PI, Math.PI * 2); // bowl
  disc(kit, a0 + 0.14, b0 + 0.025, 0.11, w, ART_INK, {}, 5, 0, Math.PI); // bottom-left dome
  onBack(kit, w, cu + 0.04, a1 - 0.03, b0 + 0.03, b0 + 0.2, ART_CLAY); // bottom-right block
  disc(kit, a1 - 0.1, b0 + 0.115, 0.05, w + 0.005, ART_INK, {}, 6);

  // 10. Two round sconces: a soft warm wash, a bright halo, a dark disc in front.
  for (const [u, y, r] of [
    [0.48, 1.5, 0.1],
    [3.05, 1.58, 0.14],
  ] as const) {
    disc(kit, u, y, r * 2.4, 0.012, WALL_WASH, { glow: 0.35 }, 16);
    disc(kit, u, y, r * 1.5, 0.02, SCONCE_GLOW, { glow: 1.6, shade: false }, 16);
    disc(kit, u - 0.012, y + 0.008, r, 0.05, SCONCE, {}, 12);
  }
}

function details(kit: LandmarkKit): void {
  // 11. Small things the low tier drops: AC unit by the arch top, feather lamp and photo frame on
  //     the left of the ledge, bird figurine, "HOMES" book on the right.
  kit.box(0, 0.18, 1.98, 2.2, ARCH_WC + 0.05, ARCH_W1 + 0.15, AC, { faces: 'XYyzZ', glow: 0.2 });
  kit.blob(0.42, 1.17, 0.14, 0.08, '#fff6e6', { glow: 1.2, shade: false, sides: 5 });
  kit.box(0.39, 0.45, 1.06, 1.11, 0.11, 0.17, '#f2f2f2');
  kit.box(0.66, 0.8, 1.06, 1.22, 0.08, 0.1, '#e9e2d5', { faces: 'Z' });
  kit.box(2.42, 2.44, 1.06, 1.3, 0.12, 0.14, ART_INK, { faces: 'xXZ' });
  poly(
    kit,
    [0, 0, 1],
    [
      [2.34, 1.32, 0.14],
      [2.54, 1.36, 0.14],
      [2.44, 1.43, 0.14],
    ],
    '#f4f1ea',
  );
  kit.box(3.05, 3.35, 1.06, 1.42, 0.1, 0.13, '#f4f1ea', { faces: 'XYZ' });
  onBack(kit, 0.135, 3.09, 3.31, 1.12, 1.3, '#6b6b6b');
}

function pampas(kit: LandmarkKit): void {
  // Pampas grass in a pale vase at the front right of the room. Drawn in a yaw-0 frame so the
  // blades face the tree (and the camera) whatever the room yaw is.
  const [x, z] = roomToLocal(3.35, 1.72);
  kit.push(x, FT, z, 0);
  // Wavy pale vase: belly, waist, lip.
  const vase: PrismOptions = { glow: 0.2, cap: false };
  kit.prism(0, 0, 0, 0.16, 0.11, 0.17, 8, VASE, vase);
  kit.prism(0, 0, 0.16, 0.3, 0.17, 0.09, 8, VASE, vase);
  kit.prism(0, 0, 0.3, 0.4, 0.09, 0.12, 8, VASE, vase);
  kit.prism(0, 0, 0.4, 0.48, 0.12, 0.08, 8, VASE, { ...vase, cap: true, top: '#8a8f86' });
  const stems: readonly (readonly [number, number])[] = [
    [-0.42, 1.68],
    [-0.3, 1.95],
    [-0.18, 2.08],
    [-0.07, 1.85],
    [0.03, 2.02],
    [0.12, 1.8],
    [0.2, 1.6],
  ];
  const plume: FaceOptions = { glow: 0.3 };
  for (const [dx, top] of stems) {
    const baseY = 0.48;
    const p0 = top - 0.46;
    const px = dx * 0.9;
    const lean = dx * 0.25;
    blade(
      kit,
      [
        [-0.01, baseY, 0],
        [0.01, baseY, 0],
        [px + 0.007, p0, 0],
        [px - 0.007, p0, 0],
      ],
      STALK,
    );
    blade(
      kit,
      [
        [px, p0 - 0.02, 0.01],
        [px + 0.055 + lean * 0.3, p0 + 0.14, 0.01],
        [px + 0.05 + lean * 0.7, p0 + 0.32, 0.01],
        [px + lean, top, 0.01],
        [px - 0.045 + lean * 0.7, p0 + 0.3, 0.01],
        [px - 0.05 + lean * 0.3, p0 + 0.12, 0.01],
      ],
      PAMPAS,
      plume,
    );
  }
  kit.pop();
}

export const build: LandmarkBuilder = (opts) => {
  const kit = new LandmarkKit(SEED, LIFT);

  kit.push(ROOM.x, 0, ROOM.z, ROOM.yaw);
  floorAndWalls(kit);
  nook(kit);
  cove(kit);
  kit.push(0, FT, 0, 0);
  bed(kit);
  wallDecor(kit);
  kit.detail(() => details(kit));
  kit.pop();
  kit.pop();
  pampas(kit);

  return kit.finish(`landmark:${SLUG}`, opts, PLATE_X);
};
