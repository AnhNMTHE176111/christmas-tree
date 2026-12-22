/** Shared types. Content schema is defined in plan 02 and fleshed out in M3. */

export type SwipeDir = 'up' | 'down' | 'left' | 'right';

export type PickType = 'card' | 'star' | 'box';

/** Attached as `object.userData.pick` on every pickable root object (plan 05). */
export interface PickInfo {
  type: PickType;
  id: number | string;
}

export type PerfTier = 'high' | 'mid' | 'low';
