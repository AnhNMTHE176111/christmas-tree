import { describe, expect, it } from 'vitest';
import { Mesh, type BufferGeometry } from 'three';
import {
  LANDMARK_MAX_TOP,
  LANDMARK_PLATE_TRIANGLES,
  LANDMARK_SLUGS,
  checkLandmark,
} from '@/scene/landmarks/kit';
import {
  PILLAR_XS,
  ROOF_TEXT,
  SIGNATURE,
  SLUG,
  TRIANGLE_BUDGET,
  build,
} from '@/scene/landmarks/dai-hoc-cong-doan';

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
    const c = build({ tier: 'high', label: 'Trường ĐH Công đoàn' });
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
    expect(glow.filter((g) => g > 0).length).toBeGreaterThan(12); // lit windows, signs, lamps
    lm.dispose();
  });

  it('stands on a 1.5 m snowy hill', () => {
    const lm = build({ tier: 'high', label: null });
    expect(lm.baseHeight).toBeCloseTo(2.05, 10);
    lm.dispose();
  });

  it('has a left wing at least 1.5 m taller than the middle block (roof letters excluded)', () => {
    const lm = build({ tier: 'high', label: null });
    const position = geometryOf(lm).getAttribute('position');
    let wingTop = -Infinity;
    let middleTop = -Infinity;
    // Core vertices only: the low tier must keep the silhouette.
    for (let i = 0; i < lm.coreTriangles * 3; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      if (x < -1.8) wingTop = Math.max(wingTop, y);
      // Body of the middle block; the roof letters and their frame stand at z >= 0.38.
      if (x > 0.3 && x < 2.4 && z < 0.3) middleTop = Math.max(middleTop, y);
    }
    expect(middleTop).toBeGreaterThan(lm.baseHeight + 2.5);
    expect(wingTop - middleTop).toBeGreaterThanOrEqual(1.5);
    lm.dispose();
  });

  it('has four pillars inside the entrance and the exact roof letters', () => {
    expect(PILLAR_XS).toHaveLength(4);
    for (let i = 0; i < PILLAR_XS.length; i++) {
      const x = PILLAR_XS[i] ?? NaN;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(2.4);
      if (i > 0) expect(x).toBeGreaterThan(PILLAR_XS[i - 1] ?? Infinity);
    }
    expect(ROOF_TEXT).toBe('TRƯỜNG ĐẠI HỌC CÔNG ĐOÀN');
    expect(ROOF_TEXT.normalize('NFC')).toBe(ROOF_TEXT);
  });

  it('documents its signature features', () => {
    expect(LANDMARK_SLUGS).toContain(SLUG);
    expect(SIGNATURE).toHaveLength(9);
    expect(SIGNATURE[1]).toContain(ROOF_TEXT);
  });
});
