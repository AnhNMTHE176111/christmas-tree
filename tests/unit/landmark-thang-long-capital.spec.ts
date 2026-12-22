import { describe, expect, it } from 'vitest';
import { Mesh, type BufferGeometry } from 'three';
import {
  LANDMARK_MAX_TOP,
  LANDMARK_PLATE_TRIANGLES,
  LANDMARK_SLUGS,
  checkLandmark,
} from '@/scene/landmarks/kit';
import { SIGNATURE, SLUG, TRIANGLE_BUDGET, build } from '@/scene/landmarks/thang-long-capital';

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
    expect(lm.coreTriangles).toBeGreaterThan(lm.triangles * 0.6);
    lm.dispose();
  });

  it('is deterministic and the name plate costs a fixed number of triangles', () => {
    const a = build({ tier: 'high', label: null });
    const b = build({ tier: 'high', label: null });
    const c = build({ tier: 'high', label: 'Thăng Long Capital' });
    const pa = geometryOf(a).getAttribute('position');
    const pb = geometryOf(b).getAttribute('position');
    expect(Array.from(pa.array)).toEqual(Array.from(pb.array));
    expect(c.triangles - a.triangles).toBe(LANDMARK_PLATE_TRIANGLES);
    for (const lm of [a, b, c]) lm.dispose();
  });

  it('has the height and the glow this landmark is known for', () => {
    const lm = build({ tier: 'high', label: null });
    const geometry = geometryOf(lm);
    const box = geometry.boundingBox;
    expect(box).not.toBeNull();
    expect(box?.max.y ?? 0).toBeGreaterThan(4.5); // metres above the ground
    expect(box?.max.y ?? 99).toBeLessThanOrEqual(LANDMARK_MAX_TOP);
    const glow = Array.from(geometry.getAttribute('aGlow').array);
    // At least 100 lit windows (6 vertices each), plus the shop strip, signs and lamp globes.
    expect(glow.filter((g) => g > 0).length).toBeGreaterThanOrEqual(600);
    lm.dispose();
  });

  it('puts the two towers on the wings and only the podium in the middle', () => {
    const lm = build({ tier: 'high', label: null });
    const position = geometryOf(lm).getAttribute('position');
    let towerA = false;
    let towerB = false;
    let middle = 0;
    for (let i = 0; i < lm.coreTriangles * 3; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      if (x < -1.3 && y > 6.5) towerA = true;
      if (x > 1.3 && y > 6.0) towerB = true;
      if (Math.abs(x) < 1.0 && y > 1.6) middle++;
    }
    expect(towerA).toBe(true);
    expect(towerB).toBe(true);
    expect(middle).toBe(0); // the tree hides the centre: nothing tall there
    expect(lm.coreTriangles / lm.triangles).toBeGreaterThanOrEqual(0.75);
    expect(lm.triangles).toBeLessThanOrEqual(TRIANGLE_BUDGET);
    lm.dispose();
  });

  it('documents its signature features', () => {
    expect(LANDMARK_SLUGS).toContain(SLUG);
    expect(SIGNATURE).toHaveLength(7);
    expect(SIGNATURE[0]).toBe('two white towers flanking the centre');
  });
});
