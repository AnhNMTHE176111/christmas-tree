import { describe, expect, it } from 'vitest';
import {
  initialTearState,
  isSwipeDir,
  tearReducer,
  type TearEvent,
  type TearState,
} from '@/gifts/tear-machine';
import type { SwipeDir } from '@/types';

const SEQ: [SwipeDir, SwipeDir, SwipeDir] = ['up', 'right', 'down'];

function run(events: TearEvent[], from: TearState = initialTearState) {
  let state = from;
  const effects: string[] = [];
  for (const e of events) {
    const r = tearReducer(state, e);
    state = r.state;
    effects.push(...r.effects.map((x) => x.type));
  }
  return { state, effects };
}

const begin: TearEvent = { type: 'begin', boxId: 'box1', sequence: SEQ, opened: false };
const tearing = () => run([begin, { type: 'focused' }]).state;

describe('tear machine', () => {
  it('begin → focusing → tearing with the first hint', () => {
    const a = tearReducer(initialTearState, begin);
    expect(a.state.phase).toBe('focusing');
    expect(a.effects).toEqual([{ type: 'focus', boxId: 'box1', again: false }]);
    const b = tearReducer(a.state, { type: 'focused' });
    expect(b.state.phase).toBe('tearing');
    expect(b.state.step).toBe(0);
    expect(b.effects).toEqual([{ type: 'hint', step: 0, dir: 'up' }]);
  });

  it('the correct direction advances one step and hints the next', () => {
    const r = tearReducer(tearing(), { type: 'swipe', dir: 'up' });
    expect(r.state.step).toBe(1);
    expect(r.effects).toEqual([
      { type: 'tear', step: 0, dir: 'up' },
      { type: 'hint', step: 1, dir: 'right' },
    ]);
  });

  it('a wrong direction does not advance', () => {
    const s = tearing();
    const r = tearReducer(s, { type: 'swipe', dir: 'left' });
    expect(r.state).toBe(s);
    expect(r.state.step).toBe(0);
    expect(r.effects).toEqual([{ type: 'wrong', step: 0, expected: 'up', got: 'left' }]);
  });

  it('3 correct swipes → opening, then lid opened → revealed → close → idle', () => {
    const { state, effects } = run(
      SEQ.map((dir) => ({ type: 'swipe', dir }) as TearEvent),
      tearing(),
    );
    expect(state.phase).toBe('opening');
    expect(state.step).toBe(3);
    expect(effects).toEqual(['tear', 'hint', 'tear', 'hint', 'tear', 'open']);
    const done = run([{ type: 'lidOpened' }, { type: 'close' }, { type: 'closed' }], state);
    expect(done.effects).toEqual(['reveal', 'close', 'idle']);
    expect(done.state).toEqual(initialTearState);
  });

  it('wrong swipes in between still need all 3 correct ones', () => {
    const { state } = run(
      [
        { type: 'swipe', dir: 'up' },
        { type: 'swipe', dir: 'up' },
        { type: 'swipe', dir: 'right' },
        { type: 'swipe', dir: 'left' },
      ],
      tearing(),
    );
    expect(state.phase).toBe('tearing');
    expect(state.step).toBe(2);
  });

  it('cancel while tearing → idle (nothing persisted)', () => {
    const s = run([{ type: 'swipe', dir: 'up' }], tearing()).state;
    const r = tearReducer(s, { type: 'cancel' });
    expect(r.state).toEqual(initialTearState);
    expect(r.effects).toEqual([{ type: 'cancel' }]);
  });

  it('cancel is ignored once the lid is opening or revealed', () => {
    const opening = run(
      SEQ.map((dir) => ({ type: 'swipe', dir }) as TearEvent),
      tearing(),
    ).state;
    expect(tearReducer(opening, { type: 'cancel' }).effects).toEqual([]);
    const revealed = tearReducer(opening, { type: 'lidOpened' }).state;
    expect(tearReducer(revealed, { type: 'cancel' }).effects).toEqual([]);
  });

  it('cannot begin tearing an opened box', () => {
    const r = tearReducer(initialTearState, { ...begin, opened: true });
    expect(r.state).toBe(initialTearState);
    expect(r.effects).toEqual([]);
  });

  it('cannot begin while another box is busy', () => {
    const s = tearing();
    expect(tearReducer(s, { ...begin, boxId: 'box2' }).effects).toEqual([]);
  });

  it('show-again only works for opened boxes and skips tearing', () => {
    expect(
      tearReducer(initialTearState, { type: 'show', boxId: 'box1', opened: false }).effects,
    ).toEqual([]);
    const { state, effects } = run([
      { type: 'show', boxId: 'box1', opened: true },
      { type: 'focused' },
    ]);
    expect(state.phase).toBe('revealed');
    expect(effects).toEqual(['focus', 'reveal']);
    expect(tearReducer(state, { type: 'swipe', dir: 'up' }).effects).toEqual([]);
  });

  it('ignores diagonal / invalid swipe values and swipes outside tearing', () => {
    const s = tearing();
    for (const dir of ['up-left', 'diagonal', null, undefined, 45, '']) {
      const r = tearReducer(s, { type: 'swipe', dir });
      expect(r.effects).toEqual([]);
      expect(r.state).toBe(s);
    }
    expect(tearReducer(initialTearState, { type: 'swipe', dir: 'up' }).effects).toEqual([]);
    const focusing = tearReducer(initialTearState, begin).state;
    expect(tearReducer(focusing, { type: 'swipe', dir: 'up' }).effects).toEqual([]);
  });

  it('rejects malformed tear sequences', () => {
    expect(tearReducer(initialTearState, { ...begin, sequence: ['up', 'down'] }).effects).toEqual(
      [],
    );
    expect(
      tearReducer(initialTearState, {
        ...begin,
        sequence: ['up', 'sideways' as SwipeDir, 'down'],
      }).effects,
    ).toEqual([]);
  });

  it('isSwipeDir', () => {
    expect(['up', 'down', 'left', 'right'].every(isSwipeDir)).toBe(true);
    expect(isSwipeDir('north')).toBe(false);
  });
});
