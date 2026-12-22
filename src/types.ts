/** Shared types. Content schema: plan 02. */

export type SwipeDir = 'up' | 'down' | 'left' | 'right';

export type PickType = 'card' | 'star' | 'box';

/** Attached as `object.userData.pick` on every pickable root object (plan 05). */
export interface PickInfo {
  type: PickType;
  id: number | string;
}

export type PerfTier = 'high' | 'mid' | 'low';

// ---------- Content schema (plan 02) ----------

export type CardLayout = 'side' | 'stack';

export interface CardContent {
  /** 1..CARD_COUNT, unique. The last id (TOP_CARD_ID) is the card on top of the tree (the star). */
  id: number;
  /** Path inside public/, WITHOUT the base (e.g. 'images/cards/01.webp'); resolve with assetUrl(). */
  image: string;
  imageAlt?: string;
  /** Optional one-line title, e.g. "Lần đầu gặp". */
  title?: string;
  /** 2–3 sentences; may contain "\n". */
  message: string;
  layout: CardLayout;
  /** Optional accent colour (hex) for the card back; defaults to the design token. */
  accent?: string;
}

export type GiftKind = 'jumpscare' | 'bts-tickets' | 'toy' | 'jungkook' | 'chicken-feet';

export interface GiftContent {
  kind: GiftKind;
  title: string;
  caption: string;
  image?: string;
  extra?: Record<string, string>;
}

export interface BoxContent {
  /** 'box1'..'box5' */
  id: string;
  wrapColor: string;
  ribbonColor: string;
  /** The 3 swipe directions, in order, that tear this box open. */
  tearSequence: [SwipeDir, SwipeDir, SwipeDir];
}

export interface MusicContent {
  src: string;
  /** 0..1 */
  volume: number;
  loopStart?: number;
  loopEnd?: number;
  credit: string;
}

export interface Content {
  recipientName: string;
  /** Exactly 10, ids 1..10. */
  cards: CardContent[];
  /** Exactly 5. */
  boxes: BoxContent[];
  /** Exactly 5, each kind once; mapped onto boxes at runtime (plan 09). */
  gifts: GiftContent[];
  music: MusicContent;
}
