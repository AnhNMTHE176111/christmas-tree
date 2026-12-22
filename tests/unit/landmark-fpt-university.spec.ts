import { describe, expect, it } from 'vitest';
import { Mesh, type BufferGeometry } from 'three';
import {
  LANDMARK_MAX_TOP,
  LANDMARK_PLATE_TRIANGLES,
  LANDMARK_SLUGS,
  checkLandmark,
} from '@/scene/landmarks/kit';
import {
  FPT_BOTTOMS,
  FPT_FLOOR,
  FPT_HEIGHTS,
  FPT_LOBBY,
  FPT_MODULE,
  FPT_STAIR_COLUMN,
  SIGNATURE,
  SLUG,
  TRIANGLE_BUDGET,
  build,
  fptCellKind,
  fptCells,
  fptColumnX,
} from '@/scene/landmarks/fpt-university';

const geometryOf = (lm: ReturnType<typeof build>): BufferGeometry =>
  (lm.group.children[0] as Mesh<BufferGeometry>).geometry;

const inLobby = (c: number, f: number): boolean =>
  c >= FPT_LOBBY.c0 && c <= FPT_LOBBY.c1 && f >= FPT_LOBBY.f0 && f <= FPT_LOBBY.f1;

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
    const c = build({ tier: 'high', label: 'Đại học\nFPT' });
    const pa = geometryOf(a).getAttribute('position');
    const pb = geometryOf(b).getAttribute('position');
    expect(Array.from(pa.array)).toEqual(Array.from(pb.array));
    expect(c.triangles - a.triangles).toBe(LANDMARK_PLATE_TRIANGLES);
    expect(c.triangles).toBeLessThanOrEqual(TRIANGLE_BUDGET);
    for (const lm of [a, b, c]) lm.dispose();
  });

  it('has the height and the glow this landmark is known for', () => {
    const lm = build({ tier: 'high', label: null });
    const geometry = geometryOf(lm);
    const box = geometry.boundingBox;
    expect(box).not.toBeNull();
    expect(box?.max.y ?? 0).toBeGreaterThan(4.5); // metres above the ground
    expect(box?.max.y ?? 99).toBeLessThanOrEqual(LANDMARK_MAX_TOP);
    expect((box?.max.y ?? 99) - lm.baseHeight).toBeLessThanOrEqual(4.2);
    const glow = Array.from(geometry.getAttribute('aGlow').array);
    expect(glow.filter((g) => g > 0).length).toBeGreaterThanOrEqual(60); // lit voids, letters, hall
    lm.dispose();
  });

  it('documents its signature features', () => {
    expect(LANDMARK_SLUGS).toContain(SLUG);
    expect(SIGNATURE).toHaveLength(8);
  });

  it('stands on the high snow hill and has the stepped seven-floor profile', () => {
    const lm = build({ tier: 'high', label: null });
    expect(lm.baseHeight).toBeCloseTo(2.55, 6);
    lm.dispose();
    expect(FPT_HEIGHTS).toHaveLength(24);
    expect(FPT_BOTTOMS).toHaveLength(FPT_HEIGHTS.length);
    expect(Math.max(...FPT_HEIGHTS)).toBe(7);
    expect(FPT_HEIGHTS.length * FPT_MODULE).toBeCloseTo(7.2, 6);
    // The peak (7 floors) is left of centre; the right wing reaches 7 floors again.
    const peak = FPT_HEIGHTS.indexOf(7);
    expect(fptColumnX(peak)).toBeLessThan(0);
    expect(FPT_HEIGHTS[FPT_HEIGHTS.length - 1]).toBe(7);
    // A lower saddle separates the main block from the right wing.
    expect(Math.min(...FPT_HEIGHTS.slice(peak, FPT_STAIR_COLUMN))).toBeLessThan(6);
  });

  it('splits the facade into a checkerboard of solid modules and voids', () => {
    const { solid, void: voids } = fptCells();
    const key = ([c, f]: [number, number]): string => `${c}:${f}`;
    const solidKeys = new Set(solid.map(key));
    expect(voids.some((cell) => solidKeys.has(key(cell)))).toBe(false);
    for (const [c, f] of solid) expect((c + f) % 2).toBe(1);
    for (const [c, f] of voids) expect((c + f) % 2).toBe(0);
    for (const [c, f] of [...solid, ...voids]) {
      expect(inLobby(c, f)).toBe(false);
      expect(f).toBeLessThan(FPT_HEIGHTS[c] ?? 0);
      expect(f).toBeGreaterThanOrEqual(FPT_BOTTOMS[c] ?? 0);
    }
    const lobbyCells = (FPT_LOBBY.c1 - FPT_LOBBY.c0 + 1) * (FPT_LOBBY.f1 - FPT_LOBBY.f0 + 1);
    const total = FPT_HEIGHTS.reduce((sum, h, c) => sum + h - (FPT_BOTTOMS[c] ?? 0), 0);
    expect(solid.length + voids.length).toBe(total - lobbyCells);
    expect(fptCellKind(FPT_LOBBY.c0, 0)).toBeNull();
    expect(fptCellKind(-1, 0)).toBeNull();
    expect(fptCellKind(FPT_HEIGHTS.length - 1, 0)).toBeNull(); // under the cantilever
  });

  it('puts every roof at its floor count (core geometry, per column)', () => {
    const lm = build({ tier: 'low', label: null });
    const position = geometryOf(lm).getAttribute('position');
    const coreTriangles = lm.coreTriangles;
    FPT_HEIGHTS.forEach((h, c) => {
      if (c === FPT_STAIR_COLUMN) return;
      // Highest core triangle spanning the centre line of the column (side walls have no width).
      const xc = fptColumnX(c) + FPT_MODULE / 2;
      let top = -Infinity;
      for (let t = 0; t < coreTriangles; t++) {
        const xs = [0, 1, 2].map((k) => position.getX(t * 3 + k));
        if (Math.min(...xs) >= xc || Math.max(...xs) <= xc) continue;
        for (let k = 0; k < 3; k++) top = Math.max(top, position.getY(t * 3 + k) - lm.baseHeight);
      }
      expect(top, `column ${c}`).toBeGreaterThanOrEqual(h * FPT_FLOOR - 1e-6);
      expect(top, `column ${c}`).toBeLessThanOrEqual(h * FPT_FLOOR + 0.1);
    });
    lm.dispose();
  });
});
