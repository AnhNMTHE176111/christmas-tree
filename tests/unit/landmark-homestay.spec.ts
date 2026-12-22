import { describe, expect, it } from 'vitest';
import { Mesh, type BufferGeometry } from 'three';
import {
  LANDMARK_MAX_TOP,
  LANDMARK_PLATE_TRIANGLES,
  LANDMARK_SLUGS,
  checkLandmark,
  insideLandmarkPad,
} from '@/scene/landmarks/kit';
import {
  ROOM,
  SIGNATURE,
  SLUG,
  TRIANGLE_BUDGET,
  build,
  roomToLocal,
} from '@/scene/landmarks/homestay';

const geometryOf = (lm: ReturnType<typeof build>): BufferGeometry =>
  (lm.group.children[0] as Mesh<BufferGeometry>).geometry;

describe(`landmark ${SLUG}`, () => {
  it('respects the shared contract on every tier', () => {
    for (const tier of ['high', 'mid', 'low'] as const) {
      const lm = build({ tier, label: 'Dòng một\nDòng hai' });
      expect(checkLandmark(lm, TRIANGLE_BUDGET)).toEqual([]);
      expect(lm.group.name).toBe(`landmark:${SLUG}`);
      lm.dispose();
    }
  });

  it('is one draw call, not pickable, and drops only detail on the low tier', () => {
    const lm = build({ tier: 'high', label: null });
    const mesh = lm.group.children[0] as Mesh<BufferGeometry>;
    expect(lm.group.children).toHaveLength(1);
    expect(mesh.layers.mask).toBe(1); // layer 0 only: never LAYER_PICKABLE
    expect(mesh.geometry.drawRange.count).toBe(lm.triangles * 3);
    lm.setTier('low');
    expect(mesh.geometry.drawRange.count).toBe(lm.coreTriangles * 3);
    expect(lm.coreTriangles).toBeLessThan(lm.triangles);
    expect(lm.coreTriangles / lm.triangles).toBeGreaterThanOrEqual(0.7);
    lm.dispose();
  });

  it('is deterministic and the name plate costs a fixed number of triangles', () => {
    const a = build({ tier: 'high', label: null });
    const b = build({ tier: 'high', label: null });
    const c = build({ tier: 'high', label: 'Homestay' });
    const pa = geometryOf(a).getAttribute('position');
    const pb = geometryOf(b).getAttribute('position');
    expect(Array.from(pa.array)).toEqual(Array.from(pb.array));
    expect(c.triangles - a.triangles).toBe(LANDMARK_PLATE_TRIANGLES);
    for (const lm of [a, b, c]) lm.dispose();
  });

  it('stands on a 2.4 m hill and stays within the height of the room', () => {
    const lm = build({ tier: 'high', label: null });
    const box = geometryOf(lm).boundingBox;
    expect(lm.baseHeight).toBeCloseTo(2.95, 6);
    expect(box).not.toBeNull();
    expect(box?.max.y ?? 99).toBeLessThanOrEqual(2.95 + 2.75 + 1e-6);
    expect(box?.max.y ?? 0).toBeGreaterThanOrEqual(2.95 + ROOM.height - 1e-6);
    expect(box?.max.y ?? 99).toBeLessThanOrEqual(LANDMARK_MAX_TOP);
    lm.dispose();
  });

  it('keeps the corner-cutaway room frame of the plan and its floor on the mound', () => {
    expect(ROOM).toMatchObject({ yaw: -35, back: 3.6, left: 2.6, height: 2.7 });
    expect(ROOM.floor).toHaveLength(5);
    for (const [u, w] of ROOM.floor) {
      const [x, z] = roomToLocal(u, w);
      expect(insideLandmarkPad(x, z)).toBe(true);
    }
    // The room corner points away from the viewer, both walls open towards the tree (+Z).
    const [, cornerZ] = roomToLocal(0, 0);
    const [backEndX, backEndZ] = roomToLocal(ROOM.back, 0);
    const [leftEndX, leftEndZ] = roomToLocal(0, ROOM.left);
    expect(cornerZ).toBeLessThan(backEndZ);
    expect(cornerZ).toBeLessThan(leftEndZ);
    expect(backEndX).toBeGreaterThan(1.3); // back wall reaches the right wing
    expect(leftEndX).toBeLessThan(-1.0); // left wall reaches the left wing
  });

  it('has the glowing LED strip, sconces and glass blocks', () => {
    const lm = build({ tier: 'high', label: null });
    const glow = Array.from(geometryOf(lm).getAttribute('aGlow').array);
    expect(glow.some((g) => g > 1.399 && g < 1.5)).toBe(true); // LED strip
    expect(glow.some((g) => g > 1.599)).toBe(true); // sconce halos
    expect(glow.filter((g) => g > 0.799 && g < 0.801).length).toBeGreaterThanOrEqual(35 * 6); // 7 x 5 blocks
    lm.dispose();
  });

  it('keeps every signature feature on the low tier (core geometry)', () => {
    const lm = build({ tier: 'low', label: null });
    const geometry = geometryOf(lm);
    const core = lm.coreTriangles * 3;
    const glow = Array.from(geometry.getAttribute('aGlow').array).slice(0, core);
    expect(glow.some((g) => g > 1.399 && g < 1.5)).toBe(true);
    expect(glow.some((g) => g > 1.599)).toBe(true);
    // Pampas plumes reach well above the bed, at the front right of the room.
    const position = geometry.getAttribute('position');
    let plume = false;
    for (let i = 0; i < core; i++) {
      if (position.getX(i) > 1.3 && position.getY(i) > 2.95 + 1.8 && position.getZ(i) > 0.8) {
        plume = true;
      }
    }
    expect(plume).toBe(true);
    lm.dispose();
  });

  it('documents its signature features', () => {
    expect(LANDMARK_SLUGS).toContain(SLUG);
    expect(SIGNATURE).toHaveLength(11);
    expect(SIGNATURE[0]).toBe('burnt-orange walls');
    expect(SIGNATURE[10]).toBe('charcoal floor');
  });
});
