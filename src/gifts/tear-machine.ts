/**
 * Pure tear-flow state machine (plan 07 / plan 11 `tear-flow.spec`). No Three.js / DOM imports:
 * `tear-flow.ts` feeds it events and performs the returned effects (camera, tweens, DOM).
 *
 *   idle → focusing → tearing(step 0..2) → opening → revealed → closing → idle
 *
 * An already-opened box skips tearing: idle → focusing(again) → revealed.
 */
import type { SwipeDir } from '@/types';

export type TearPhase = 'idle' | 'focusing' | 'tearing' | 'opening' | 'revealed' | 'closing';

export const TEAR_STEPS = 3;

export interface TearState {
  phase: TearPhase;
  boxId: string | null;
  /** Number of wrap panels torn so far (0..3). */
  step: number;
  sequence: readonly SwipeDir[];
  /** Showing an already-opened gift again (no tearing). */
  again: boolean;
}

export type TearEvent =
  | { type: 'begin'; boxId: string; sequence: readonly SwipeDir[]; opened: boolean }
  /** Show an opened box's gift again (single tap). Ignored for unopened boxes. */
  | { type: 'show'; boxId: string; opened: boolean }
  | { type: 'focused' }
  | { type: 'swipe'; dir: unknown }
  | { type: 'cancel' }
  | { type: 'lidOpened' }
  | { type: 'close' }
  | { type: 'closed' };

export type TearEffect =
  | { type: 'focus'; boxId: string; again: boolean }
  | { type: 'hint'; step: number; dir: SwipeDir }
  | { type: 'tear'; step: number; dir: SwipeDir }
  | { type: 'wrong'; step: number; expected: SwipeDir; got: SwipeDir }
  | { type: 'open' }
  | { type: 'reveal'; again: boolean }
  | { type: 'cancel' }
  | { type: 'close' }
  | { type: 'idle' };

export interface TearResult {
  state: TearState;
  /** Effects to run, in order. Empty when the event was ignored. */
  effects: TearEffect[];
}

const DIRS: readonly SwipeDir[] = ['up', 'down', 'left', 'right'];

export function isSwipeDir(v: unknown): v is SwipeDir {
  return typeof v === 'string' && (DIRS as readonly string[]).includes(v);
}

export const initialTearState: TearState = Object.freeze({
  phase: 'idle',
  boxId: null,
  step: 0,
  sequence: [],
  again: false,
}) as TearState;

const ignore = (state: TearState): TearResult => ({ state, effects: [] });

export function tearReducer(state: TearState, event: TearEvent): TearResult {
  switch (event.type) {
    case 'begin': {
      // Opened boxes never tear again (requirements §2); the caller shows the gift instead.
      if (state.phase !== 'idle' || event.opened) return ignore(state);
      if (event.sequence.length !== TEAR_STEPS || !event.sequence.every(isSwipeDir))
        return ignore(state);
      const next: TearState = {
        phase: 'focusing',
        boxId: event.boxId,
        step: 0,
        sequence: [...event.sequence],
        again: false,
      };
      return { state: next, effects: [{ type: 'focus', boxId: event.boxId, again: false }] };
    }
    case 'show': {
      if (state.phase !== 'idle' || !event.opened) return ignore(state);
      const next: TearState = {
        phase: 'focusing',
        boxId: event.boxId,
        step: TEAR_STEPS,
        sequence: [],
        again: true,
      };
      return { state: next, effects: [{ type: 'focus', boxId: event.boxId, again: true }] };
    }
    case 'focused': {
      if (state.phase !== 'focusing') return ignore(state);
      if (state.again)
        return {
          state: { ...state, phase: 'revealed' },
          effects: [{ type: 'reveal', again: true }],
        };
      const dir = state.sequence[0]!;
      return {
        state: { ...state, phase: 'tearing', step: 0 },
        effects: [{ type: 'hint', step: 0, dir }],
      };
    }
    case 'swipe': {
      if (state.phase !== 'tearing' || !isSwipeDir(event.dir)) return ignore(state);
      const expected = state.sequence[state.step]!;
      if (event.dir !== expected)
        return {
          state,
          effects: [{ type: 'wrong', step: state.step, expected, got: event.dir }],
        };
      const step = state.step + 1;
      const tear: TearEffect = { type: 'tear', step: state.step, dir: event.dir };
      if (step >= TEAR_STEPS)
        return { state: { ...state, phase: 'opening', step }, effects: [tear, { type: 'open' }] };
      return {
        state: { ...state, step },
        effects: [tear, { type: 'hint', step, dir: state.sequence[step]! }],
      };
    }
    case 'cancel': {
      // Only before the lid opens: nothing has been persisted yet.
      if (state.phase !== 'tearing') return ignore(state);
      return { state: initialTearState, effects: [{ type: 'cancel' }] };
    }
    case 'lidOpened': {
      if (state.phase !== 'opening') return ignore(state);
      return {
        state: { ...state, phase: 'revealed' },
        effects: [{ type: 'reveal', again: false }],
      };
    }
    case 'close': {
      if (state.phase !== 'revealed') return ignore(state);
      return { state: { ...state, phase: 'closing' }, effects: [{ type: 'close' }] };
    }
    case 'closed': {
      if (state.phase !== 'closing') return ignore(state);
      return { state: initialTearState, effects: [{ type: 'idle' }] };
    }
    default:
      return ignore(state);
  }
}
