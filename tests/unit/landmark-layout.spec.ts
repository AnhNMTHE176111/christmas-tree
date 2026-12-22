import { describe, expect, it } from 'vitest';
import { content } from '@/content';
import { LANDMARK_SLUGS } from '@/scene/landmarks/kit';
import {
  behindness,
  faceYaw,
  isLandmarkId,
  LANDMARK_IDS,
  LANDMARK_RING_RADIUS,
  riseOf,
  riseReduced,
  RISE_END,
  RISE_START,
  SLOT_STEP,
  slotAngle,
  slotPosition,
  slotRotationY,
} from '@/scene/landmarks/layout';

const DEG = Math.PI / 180;
/** Rotate (x, z) about +Y by `a` (three.js convention). */
const rotY = (x: number, z: number, a: number): [number, number] => [
  x * Math.cos(a) + z * Math.sin(a),
  -x * Math.sin(a) + z * Math.cos(a),
];

describe('landmark ring layout (plan 16 §2.1)', () => {
  it('has the LED sign first, then the five landmarks in the owner order', () => {
    expect(LANDMARK_IDS).toEqual(['led-sign', ...LANDMARK_SLUGS]);
    expect(LANDMARK_IDS).toEqual([
      'led-sign',
      'thang-long-capital',
      'fpt-university',
      'dai-hoc-cong-doan',
      'tay-ho-riverview',
      'homestay',
    ]);
    expect(SLOT_STEP).toBeCloseTo(60 * DEG);
    expect(isLandmarkId('homestay')).toBe(true);
    expect(isLandmarkId('nope')).toBe(false);
  });

  it('places slot 0 on -Z of the group and every slot on the ring', () => {
    const [x0, y0, z0] = slotPosition(0);
    expect(x0).toBeCloseTo(0);
    expect(y0).toBe(0);
    expect(z0).toBeCloseTo(-LANDMARK_RING_RADIUS);
    for (let k = 0; k < 6; k++) {
      const [x, , z] = slotPosition(k);
      expect(Math.hypot(x, z)).toBeCloseTo(LANDMARK_RING_RADIUS);
      expect(Math.atan2(x, z)).toBeCloseTo(
        Math.atan2(Math.sin(slotAngle(k)), Math.cos(slotAngle(k))),
      );
    }
  });

  it('turns local +Z of every slot towards the tree', () => {
    for (let k = 0; k < 6; k++) {
      const [px, , pz] = slotPosition(k);
      const [zx, zz] = rotY(0, 1, slotRotationY(k));
      // Local +Z, seen from the slot, points at the origin.
      expect(zx).toBeCloseTo(-px / LANDMARK_RING_RADIUS);
      expect(zz).toBeCloseTo(-pz / LANDMARK_RING_RADIUS);
    }
  });

  it('maps local +X of the slot right behind the tree onto world +X (screen right)', () => {
    for (const frontTheta of [0, 0.7, -2.1]) {
      for (let k = 0; k < 6; k++) {
        const yaw = faceYaw(k, frontTheta);
        // slot → group (rotation.y = frontTheta) → root (rotation.y = yaw)
        const total = slotRotationY(k) + frontTheta + yaw;
        const [xx, xz] = rotY(1, 0, total);
        expect(xx).toBeCloseTo(1);
        expect(xz).toBeCloseTo(0);
        // ...and the slot itself sits on world -Z (behind the tree).
        const [px, , pz] = slotPosition(k);
        const [wx, wz] = rotY(px, pz, frontTheta + yaw);
        expect(wx).toBeCloseTo(0);
        expect(wz).toBeCloseTo(-LANDMARK_RING_RADIUS);
      }
    }
  });

  it('steps 60° per slot and is fully behind the tree at faceYaw', () => {
    for (const frontTheta of [0, 1.3]) {
      for (let k = 0; k < 6; k++) {
        expect(faceYaw(k + 1, frontTheta) - faceYaw(k, frontTheta)).toBeCloseTo(60 * DEG);
        expect(behindness(k, frontTheta, faceYaw(k, frontTheta))).toBeCloseTo(1);
        expect(riseOf(behindness(k, frontTheta, faceYaw(k, frontTheta)))).toBe(1);
      }
    }
  });

  it('shows at most 3 slots and at least one fully, for every yaw', () => {
    for (const frontTheta of [0, 2.4]) {
      for (let i = 0; i < 720; i++) {
        const yaw = (i / 720) * Math.PI * 2 - Math.PI;
        const rises = LANDMARK_IDS.map((_, k) => riseOf(behindness(k, frontTheta, yaw)));
        expect(rises.filter((r) => r > 0).length).toBeLessThanOrEqual(3);
        expect(rises.some((r) => r === 1)).toBe(true);
        const reduced = LANDMARK_IDS.map((_, k) => riseReduced(behindness(k, frontTheta, yaw)));
        expect(reduced.every((r) => r === 0 || r === 1)).toBe(true);
      }
    }
  });

  it('increasing yaw (drag left → right) brings the next slot behind the tree', () => {
    for (const frontTheta of [0, -0.9]) {
      const order: number[] = [];
      for (let i = 0; i <= 360; i++) {
        const yaw = faceYaw(0, frontTheta) + i * DEG;
        const b = LANDMARK_IDS.map((_, k) => behindness(k, frontTheta, yaw));
        const best = b.indexOf(Math.max(...b));
        if (order[order.length - 1] !== best) order.push(best);
      }
      expect(order).toEqual([0, 1, 2, 3, 4, 5, 0]);
    }
  });

  it('rises between 84° and 70° off-centre', () => {
    expect(riseOf(Math.cos(85 * DEG))).toBe(0);
    expect(riseOf(Math.cos(69 * DEG))).toBe(1);
    expect(riseOf((RISE_START + RISE_END) / 2)).toBeCloseTo(0.5);
    expect(riseOf(-1)).toBe(0);
  });
});

describe('backdrop content (plan 16 §5.3)', () => {
  const b = content.backdrop;
  it('has the sign text and a label for every landmark', () => {
    expect(b.sign.line1).toBe('Merry Christmas');
    expect(b.sign.line2 ?? content.recipientName).toBe('Nguyệt');
    expect(Object.keys(b.labels).sort()).toEqual([...LANDMARK_SLUGS].sort());
  });

  it('keeps labels short enough for the name plate, in NFC', () => {
    for (const label of [...Object.values(b.labels), b.sign.line1, b.sign.line2 ?? '']) {
      expect(label).toBe(label.normalize('NFC'));
    }
    for (const label of Object.values(b.labels)) {
      const lines = label.split('\n');
      expect(lines.length).toBeLessThanOrEqual(2);
      for (const line of lines) expect(Array.from(line).length).toBeLessThanOrEqual(11);
    }
  });
});
