/**
 * M7 visual polish constants (plan 00 review notes). Kept apart from src/config.ts so the polish
 * pass doesn't touch camera / tree / card placement numbers. Values here supersede the matching
 * colour/size constants in config.ts for the files that import them.
 */

// ---------- Ground + fog ----------
/** Night snow: dark blue-white (was #b9c8f0, which read as bright pale blue under the hemi light). */
export const NIGHT_GROUND_COLOR = '#4a5888';
/** Fog colour: a bit darker than the sky's horizon stop so the foreground stays "night". */
export const NIGHT_FOG_COLOR = '#25356f';
/** Warm light pool on the snow under the tree (added in the ground shader, linear colour × strength). */
export const GROUND_GLOW = { color: '#ffc27a', strength: 0.2, radius: 2.4 };
/** Ground darkens toward this factor away from the glow (keeps the near foreground moody). */
export const GROUND_EDGE_DARKEN = 0.6;
/** Sparse cold glints in the snow (fraction of cells that glint, size in metres). */
export const GROUND_GLINT = { density: 0.03, cell: 0.16, strength: 0.35 };

// ---------- Mountains ----------
/**
 * Two cylinder rings (one draw call each); the far ring's texture holds two ridges, so three layers
 * read with the same draw-call count. Ridge heights are fractions of the texture height (0 = top).
 * Bottoms fade into the fog colour.
 */
export const NIGHT_MOUNTAINS: ReadonlyArray<{
  radius: number;
  height: number;
  base: number;
  seed: number;
  ridges: ReadonlyArray<{ color: string; cap: string; level: number; amp: number; seed: number }>;
}> = [
  {
    radius: 38,
    height: 9,
    base: -1.5,
    seed: 11,
    ridges: [
      { color: '#2a3a78', cap: '#4f62a0', level: 0.3, amp: 0.7, seed: 11 },
      { color: '#202e64', cap: '#3f5290', level: 0.5, amp: 0.5, seed: 17 },
    ],
  },
  {
    radius: 30,
    height: 5.2,
    base: -1.5,
    seed: 23,
    ridges: [{ color: '#18234f', cap: '#34467f', level: 0.36, amp: 0.55, seed: 23 }],
  },
];

// ---------- Star ----------
export const STAR_POLISH = {
  /** Emissive when locked / unlocked (unlocked is scaled down when the camera is close). */
  emissiveLocked: 0.6,
  emissiveUnlocked: 1.35,
  /** Unlocked emissive and halo shrink to this fraction at `nearDist` (full at `farDist`). */
  closeFactor: 0.75,
  nearDist: 3.5,
  farDist: 8,
  haloLocked: 0.55,
  haloUnlocked: 1.0,
  /** Halo quad size in multiples of STAR_OUTER_RADIUS. */
  haloSize: 5.5,
  /** Cross-flare ray strength relative to the halo. */
  rays: 0.45,
  /** Share of sparkle particles visible while locked, and their opacity. */
  sparkleLockedShare: 0.25,
  sparkleLockedOpacity: 0.45,
} as const;

// ---------- Snow ----------
export const SNOW_NEAR_POLISH = { size: 0.036, alphaFactor: 0.42 };

// ---------- Far-side cards ----------
/** Card opacity = smoothstep(from, to, facing) where facing = cos(card normal, dir to camera). */
export const CARD_FADE_FACING: [number, number] = [-0.12, 0.22];
