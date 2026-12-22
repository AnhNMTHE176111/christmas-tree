import { describe, expect, it } from 'vitest';
import {
  BOX_HIT_SIZE,
  BOX_LID,
  BOX_RING_RADIUS,
  BOX_SCALE_RANGE,
  BOX_SPIN_JITTER,
  PICK_OCCLUDER_RADIUS,
  TREE_RADIUS,
} from '@/config';
import { content } from '@/content';
import { layoutBoxes } from '@/gifts/box-layout';

const ids = content.boxes.map((b) => b.id);
const TAU = Math.PI * 2;
const norm = (a: number) => ((a % TAU) + TAU) % TAU;

describe('gift box layout', () => {
  for (const seed of [1, 42, 20261224, 0xdeadbeef]) {
    for (const base of [0, 1.3, -2.7]) {
      it(`seed ${seed}, base ${base}: 5 boxes on the ring, outside the pick occluder`, () => {
        const boxes = layoutBoxes(ids, seed, base);
        expect(boxes.map((b) => b.id)).toEqual(ids);
        // Base radius of the invisible pick-occluder cone inside the canopy (y = 0.42).
        const occluderR = PICK_OCCLUDER_RADIUS * TREE_RADIUS;
        for (const b of boxes) {
          const r = Math.hypot(b.x, b.z);
          expect(r).toBeCloseTo(BOX_RING_RADIUS, 6);
          // Even the hit proxy (largest extent, scaled, rotated) stays clear of the occluder.
          const halfDiag = (BOX_HIT_SIZE / 2) * Math.SQRT2 * b.scale;
          expect(r - halfDiag).toBeGreaterThan(occluderR);
          expect(b.scale).toBeGreaterThanOrEqual(BOX_SCALE_RANGE[0]);
          expect(b.scale).toBeLessThanOrEqual(BOX_SCALE_RANGE[1]);
          expect(Math.abs(b.spin)).toBeLessThanOrEqual(BOX_SPIN_JITTER);
        }
        // 5 distinct, evenly spread angles.
        const angles = boxes.map((b) => norm(b.theta)).sort((a, b) => a - b);
        expect(new Set(angles.map((a) => a.toFixed(4))).size).toBe(5);
        for (let i = 0; i < angles.length; i++) {
          const next = i + 1 < angles.length ? angles[i + 1]! : angles[0]! + TAU;
          expect(next - angles[i]!).toBeCloseTo(TAU / 5, 6);
        }
        // Neighbouring lids never touch.
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i]!;
            const c = boxes[j]!;
            const reach = (BOX_LID.w / 2) * Math.SQRT2 * (a.scale + c.scale);
            expect(Math.hypot(a.x - c.x, a.z - c.z)).toBeGreaterThan(reach);
          }
      });
    }
  }

  it('box 1 sits at the base angle (front-centre at the default view)', () => {
    const [first] = layoutBoxes(ids, 7, 0.8);
    expect(first!.theta).toBeCloseTo(0.8, 6);
  });

  it('is deterministic per seed and differs across seeds', () => {
    expect(layoutBoxes(ids, 99, 0)).toEqual(layoutBoxes(ids, 99, 0));
    expect(layoutBoxes(ids, 99, 0)[0]!.spin).not.toBe(layoutBoxes(ids, 100, 0)[0]!.spin);
  });
});
