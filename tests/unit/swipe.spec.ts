import { describe, expect, it } from 'vitest';
import { classifySwipe } from '@/interaction/gestures';

const O = { x: 200, y: 400 };
const at = (deg: number, dist: number) => ({
  // deg measured from +x axis, screen y grows downward
  x: O.x + Math.cos((deg * Math.PI) / 180) * dist,
  y: O.y + Math.sin((deg * Math.PI) / 180) * dist,
});

describe('classifySwipe', () => {
  it('detects the four directions', () => {
    expect(classifySwipe(O, { x: O.x, y: O.y - 120 }, 200)).toBe('up');
    expect(classifySwipe(O, { x: O.x, y: O.y + 120 }, 200)).toBe('down');
    expect(classifySwipe(O, { x: O.x - 120, y: O.y }, 200)).toBe('left');
    expect(classifySwipe(O, { x: O.x + 120, y: O.y }, 200)).toBe('right');
  });

  it('rejects swipes that are too short', () => {
    expect(classifySwipe(O, { x: O.x + 40, y: O.y }, 150)).toBeNull();
    expect(classifySwipe(O, { x: O.x, y: O.y - 47.9 }, 150)).toBeNull();
  });

  it('accepts the minimum distance', () => {
    expect(classifySwipe(O, { x: O.x, y: O.y - 48 }, 150)).toBe('up');
  });

  it('rejects swipes that are too slow', () => {
    expect(classifySwipe(O, { x: O.x + 200, y: O.y }, 601)).toBeNull();
    expect(classifySwipe(O, { x: O.x + 200, y: O.y }, 2000)).toBeNull();
  });

  it('rejects a 45° diagonal', () => {
    expect(classifySwipe(O, at(45, 150), 200)).toBeNull();
    expect(classifySwipe(O, at(-45, 150), 200)).toBeNull();
    expect(classifySwipe(O, at(135, 150), 200)).toBeNull();
    expect(classifySwipe(O, at(-135, 150), 200)).toBeNull();
  });

  it('accepts 30° off-axis', () => {
    expect(classifySwipe(O, at(30, 150), 200)).toBe('right');
    expect(classifySwipe(O, at(-30, 150), 200)).toBe('right');
    expect(classifySwipe(O, at(180 - 30, 150), 200)).toBe('left');
    expect(classifySwipe(O, at(-90 + 30, 150), 200)).toBe('up'); // 30° off vertical
    expect(classifySwipe(O, at(90 - 30, 150), 200)).toBe('down');
  });

  it('rejects 40° off-axis (beyond the 35° limit)', () => {
    expect(classifySwipe(O, at(40, 150), 200)).toBeNull();
  });
});
