/**
 * Which decorative charms sit on which card (plan 15 §3). Edit this file to change them.
 *
 * Positions (all chosen so a charm never covers the wish text, the ✕ ‹ › buttons or the middle of
 * the photo, where faces usually are):
 * - 'hang-left' | 'hang-mid' | 'hang-right': a keychain (gold split ring + short chain + pendant)
 *   hanging from the top edge of the card, in the empty strip between "THIỆP SỐ N" and ✕.
 *   It swings gently (no swinging with prefers-reduced-motion).
 * - 'photo-tl' | 'photo-tr' | 'photo-bl' | 'photo-br': a die-cut sticker on a corner of the photo.
 *
 * Charm kinds: see CHARM_KINDS in ./charm-svgs.ts (teddy, pine, bts, heart, mic, snowflake,
 * candy-cane, bell, star, gingerbread, mitten).
 */
import type { CharmKind, CharmStyle } from './charm-svgs';

export type { CharmKind } from './charm-svgs';

export const CHARM_POSITIONS = [
  'hang-left',
  'hang-mid',
  'hang-right',
  'photo-tl',
  'photo-tr',
  'photo-bl',
  'photo-br',
] as const;

export type CharmPosition = (typeof CHARM_POSITIONS)[number];

export interface CharmPlacement {
  charm: CharmKind;
  position: CharmPosition;
}

/** A placement plus the deterministic per-card look (tilt, swing phase). */
export interface ResolvedCharm extends CharmPlacement {
  style: CharmStyle;
  /** Resting rotation, degrees. */
  tilt: number;
  /** Swing animation offset, seconds (negative = already mid-swing when the card opens). */
  delay: number;
  /** Swing period, seconds. */
  period: number;
}

/**
 * Per-card overrides: card id → charms. Cards not listed here get a default set (rotating through
 * DEFAULT_SETS by id), so any number of cards works. Example:
 *   3: [{ charm: 'teddy', position: 'hang-mid' }, { charm: 'heart', position: 'photo-bl' }],
 */
export const CARD_CHARMS: Readonly<Record<number, readonly CharmPlacement[]>> = {};

/** Default sets for the hanging cards, picked by `(id - 1) % length`. 2–3 charms each. */
export const DEFAULT_SETS: readonly (readonly CharmPlacement[])[] = [
  [
    { charm: 'teddy', position: 'hang-mid' },
    { charm: 'candy-cane', position: 'photo-bl' },
    { charm: 'snowflake', position: 'photo-tr' },
  ],
  [
    { charm: 'bts', position: 'hang-mid' },
    { charm: 'heart', position: 'photo-br' },
    { charm: 'pine', position: 'photo-tl' },
  ],
  [
    { charm: 'pine', position: 'hang-left' },
    { charm: 'bell', position: 'hang-right' },
    { charm: 'gingerbread', position: 'photo-bl' },
  ],
  [
    { charm: 'heart', position: 'hang-mid' },
    { charm: 'mitten', position: 'photo-tr' },
    { charm: 'star', position: 'photo-bl' },
  ],
  [
    { charm: 'mic', position: 'hang-left' },
    { charm: 'bts', position: 'hang-right' },
    { charm: 'teddy', position: 'photo-br' },
  ],
  [
    { charm: 'mitten', position: 'hang-mid' },
    { charm: 'gingerbread', position: 'photo-tl' },
    { charm: 'candy-cane', position: 'photo-br' },
  ],
  [
    { charm: 'snowflake', position: 'hang-left' },
    { charm: 'teddy', position: 'hang-right' },
    { charm: 'heart', position: 'photo-bl' },
  ],
];

/** The top (last) card: a fuller, more festive set. */
export const TOP_CARD_CHARMS: readonly CharmPlacement[] = [
  { charm: 'star', position: 'hang-left' },
  { charm: 'bts', position: 'hang-mid' },
  { charm: 'heart', position: 'hang-right' },
  { charm: 'pine', position: 'photo-tl' },
  { charm: 'bell', position: 'photo-br' },
];

export function charmStyle(position: CharmPosition): CharmStyle {
  return position.startsWith('hang-') ? 'hang' : 'sticker';
}

/** Small deterministic hash → [0, 1). */
export function unitHash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Placements for a card (override → top set → rotating default). */
export function charmPlacementsFor(cardId: number, isTop: boolean): readonly CharmPlacement[] {
  const override = CARD_CHARMS[cardId];
  if (override) return override;
  if (isTop) return TOP_CARD_CHARMS;
  const n = DEFAULT_SETS.length;
  const index = (((Math.floor(cardId) - 1) % n) + n) % n;
  return DEFAULT_SETS[index]!;
}

/**
 * Charms to draw on a card, with a deterministic tilt and swing phase per card and slot.
 * Duplicate positions are dropped (first wins) so a typo in CARD_CHARMS cannot stack two charms.
 */
export function charmsFor(cardId: number, isTop: boolean): ResolvedCharm[] {
  const seen = new Set<CharmPosition>();
  const out: ResolvedCharm[] = [];
  charmPlacementsFor(cardId, isTop).forEach((placement, i) => {
    if (seen.has(placement.position)) return;
    seen.add(placement.position);
    const style = charmStyle(placement.position);
    const r1 = unitHash(cardId, i * 2 + 1);
    const r2 = unitHash(cardId, i * 2 + 2);
    // Stickers lean outwards from their corner; keychains rest almost upright.
    const outward = placement.position.endsWith('l') ? -1 : 1;
    const tilt =
      style === 'sticker' ? Math.round(outward * (7 + r1 * 9)) : Math.round((r1 - 0.5) * 8);
    out.push({
      ...placement,
      style,
      tilt,
      delay: -Math.round(r2 * 30) / 10,
      period: Math.round((2.6 + r1 * 1.2) * 10) / 10,
    });
  });
  return out;
}
