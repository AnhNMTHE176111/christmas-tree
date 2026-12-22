/**
 * Landmark ring layout (plan 16 §2.1). Pure maths, no three.js.
 *
 * The camera rig rotates `app.root` by `yaw` around +Y and the camera stays on +Z. The ring group
 * is a child of `root` with rotation.y = frontTheta (card 1's angle), so slot 0 (the LED sign) sits
 * right behind the tree at the default yaw whatever the card layout seed is.
 * World angle 0 faces the camera, π is right behind the tree.
 */

/** Ring order (owner decision 2026-12-22). Same order as LANDMARK_SLUGS in kit.ts, after the sign. */
export const LANDMARK_IDS = [
  'led-sign',
  'thang-long-capital',
  'fpt-university',
  'dai-hoc-cong-doan',
  'tay-ho-riverview',
  'homestay',
] as const;
export type LandmarkId = (typeof LANDMARK_IDS)[number];

export const LANDMARK_RING_RADIUS = 8.5;
export const SLOT_STEP = (Math.PI * 2) / LANDMARK_IDS.length; // 60°

/** Behindness where a landmark starts / finishes rising out of the snow (cos 84° / cos 70°). */
export const RISE_START = 0.1;
export const RISE_END = 0.34;
/** prefers-reduced-motion: no tween, the landmark pops at this behindness (≈ 77°). */
export const RISE_REDUCED_AT = 0.22;

export function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Angle of slot k inside the ring group (slot 0 is on the group's -Z). */
export const slotAngle = (k: number): number => Math.PI - k * SLOT_STEP;

/** Centre of slot k inside the ring group. */
export const slotPosition = (k: number): [number, number, number] => [
  Math.sin(slotAngle(k)) * LANDMARK_RING_RADIUS,
  0,
  Math.cos(slotAngle(k)) * LANDMARK_RING_RADIUS,
];

/** rotation.y of slot k: local +Z points at the tree, local +X is "right" as seen from the tree. */
export const slotRotationY = (k: number): number => slotAngle(k) + Math.PI;

/** Rig yaw that puts slot k right behind the tree. */
export const faceYaw = (k: number, frontTheta: number): number => -frontTheta + k * SLOT_STEP;

/** 1 = right behind the tree, 0 = beside it, -1 = between the camera and the tree. */
export const behindness = (k: number, frontTheta: number, yaw: number): number =>
  -Math.cos(slotAngle(k) + frontTheta + yaw);

/** 0 = hidden, 1 = fully shown. */
export const riseOf = (b: number): number => smoothstep(RISE_START, RISE_END, b);

/** Rise with prefers-reduced-motion: a hard switch, never a tween. */
export const riseReduced = (b: number): number => (b >= RISE_REDUCED_AT ? 1 : 0);

export function isLandmarkId(v: unknown): v is LandmarkId {
  return typeof v === 'string' && (LANDMARK_IDS as readonly string[]).includes(v);
}
