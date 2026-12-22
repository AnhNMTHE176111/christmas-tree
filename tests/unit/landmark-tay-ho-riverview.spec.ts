import { describe, expect, it } from 'vitest';
import { Mesh, type BufferGeometry } from 'three';
import {
  LANDMARK_MAX_TOP,
  LANDMARK_PLATE_TRIANGLES,
  LANDMARK_SLUGS,
  checkLandmark,
} from '@/scene/landmarks/kit';
import { SIGNATURE, SLUG, TRIANGLE_BUDGET, build } from '@/scene/landmarks/tay-ho-riverview';

const geometryOf = (lm: ReturnType<typeof build>): BufferGeometry =>
  (lm.group.children[0] as Mesh<BufferGeometry>).geometry;

/** Core vertices only (the low tier draws these): [x, y, z] in metres above the ground. */
const coreVertices = (lm: ReturnType<typeof build>): [number, number, number][] => {
  const position = geometryOf(lm).getAttribute('position');
  const out: [number, number, number][] = [];
  for (let i = 0; i < lm.coreTriangles * 3; i++) {
    out.push([position.getX(i), position.getY(i), position.getZ(i)]);
  }
  return out;
};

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
    const c = build({ tier: 'high', label: 'Tây Hồ River View' });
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
    expect(glow.filter((g) => g > 0).length).toBeGreaterThanOrEqual(400); // §9: lit windows, sign
    lm.dispose();
  });

  it('has a rounded half-cylinder end on the left (plan 16 §9)', () => {
    const lm = build({ tier: 'low', label: null });
    const core = coreVertices(lm);
    const cx = -2.45;
    const cz = 0.1;
    const r = 0.95;
    // The curve reaches x = cx - R.
    expect(core.some(([x]) => x < -3.3)).toBe(true);
    // Above the mound, everything left of the slab lies on or inside the half cylinder.
    const outside = core.filter(
      ([x, y, z]) => y > 1 && x < cx && Math.hypot(x - cx, z - cz) > r + 0.05,
    );
    expect(outside).toEqual([]);
    lm.dispose();
  });

  it('puts the highest point (the RIVERVIEW sign) on the main tower and keeps the second tower behind', () => {
    const lm = build({ tier: 'low', label: null });
    const core = coreVertices(lm);
    const top = core.reduce((best, v) => (v[1] > best[1] ? v : best));
    expect(top[0]).toBeLessThan(0);
    expect(top[1]).toBeGreaterThanOrEqual(6.5);
    expect(core.some(([x, y, z]) => x > 1 && z < -0.3 && y > 5.5)).toBe(true);
    lm.dispose();
  });

  it('documents its signature features', () => {
    expect(LANDMARK_SLUGS).toContain(SLUG);
    expect(SIGNATURE).toHaveLength(7);
    expect(SIGNATURE[0]).toBe('rounded half-cylinder end on the left');
    expect(SIGNATURE[5]).toBe('red RIVERVIEW sign on the roof of the curved end');
  });
});
