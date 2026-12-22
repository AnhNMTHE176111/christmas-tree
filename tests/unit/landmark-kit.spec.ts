import { describe, expect, it } from 'vitest';
import { BufferGeometry, Group, Mesh } from 'three';
import {
  checkLandmark,
  LANDMARK_MAX_TOP,
  LANDMARK_MOUND_HEIGHT,
  LANDMARK_MOUND_TRIANGLES,
  LANDMARK_PLATE_TRIANGLES,
  LandmarkKit,
  type LandmarkBuild,
} from '@/scene/landmarks/kit';
import { buildPlaceholder, LANDMARK_BUDGETS, resolveModule } from '@/scene/landmarks';

const finish = (kit: LandmarkKit, label: string | null = null): LandmarkBuild =>
  kit.finish('test', { tier: 'high', label });
const geometryOf = (b: LandmarkBuild) => (b.group.children[0] as Mesh).geometry as BufferGeometry;
const positions = (b: LandmarkBuild) => Array.from(geometryOf(b).getAttribute('position').array);
const MOUND = LANDMARK_MOUND_TRIANGLES;

describe('landmark kit primitives (plan 16 §4)', () => {
  it('counts triangles per primitive', () => {
    expect(finish(new LandmarkKit()).triangles).toBe(MOUND);
    expect(finish(new LandmarkKit(), 'Tên\nđịa điểm').triangles).toBe(
      MOUND + LANDMARK_PLATE_TRIANGLES,
    );
    expect(finish(new LandmarkKit().box(-1, 1, 0, 1, -1, 1, '#fff')).triangles).toBe(MOUND + 10);
    expect(
      finish(new LandmarkKit().box(-1, 1, 0, 1, -1, 1, '#fff', { faces: 'Z' })).triangles,
    ).toBe(MOUND + 2);
    expect(finish(new LandmarkKit().prism(0, 0, 0, 1, 1, 1, 6, '#fff')).triangles).toBe(
      MOUND + 6 * 2 + 6,
    );
    expect(
      finish(new LandmarkKit().prism(0, 0, 0, 1, 1, 1, 6, '#fff', { cap: false })).triangles,
    ).toBe(MOUND + 12);
    // A cone (r1 = 0): the top triangles are degenerate and skipped, no cap.
    expect(finish(new LandmarkKit().prism(0, 0, 0, 1, 1, 0, 6, '#fff')).triangles).toBe(MOUND + 6);
    expect(finish(new LandmarkKit().blob(0, 1, 0, 0.5, '#fff')).triangles).toBe(MOUND + 20);
    expect(
      finish(
        new LandmarkKit().text('Thăng Long', {
          center: [0, 1, 0],
          width: 2,
          height: 0.5,
          color: '#fff',
        }),
      ).triangles,
    ).toBe(MOUND + 2);
  });

  it('gives box faces outward normals', () => {
    const b = finish(new LandmarkKit().box(-1, 1, 0, 2, -1, 1, '#fff'));
    const g = geometryOf(b);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    // The first 10 triangles (30 vertices) are the box; centre is (0, base + 1, 0).
    const cy = b.baseHeight + 1;
    for (let i = 0; i < 30; i++) {
      const dot =
        pos.getX(i) * nor.getX(i) + (pos.getY(i) - cy) * nor.getY(i) + pos.getZ(i) * nor.getZ(i);
      expect(dot).toBeGreaterThan(0);
    }
  });

  it('push/pop: (1, 0, 0) in a frame turned 90° lands on (0, 0, -1)', () => {
    const kit = new LandmarkKit();
    kit.push(0, 0, 0, 90).tri([1, 0, 0], [1, 0, 0.1], [1, 0.1, 0], '#fff').pop();
    kit.tri([1, 0, 0], [1, 0, 0.1], [1, 0.1, 0], '#fff');
    const p = positions(finish(kit));
    expect(p[0]).toBeCloseTo(0);
    expect(p[2]).toBeCloseTo(-1);
    expect(p[9]).toBeCloseTo(1); // after pop: back in the root frame
    expect(p[11]).toBeCloseTo(0);
    // push also translates, in the parent frame.
    const k2 = new LandmarkKit();
    k2.push(1, 0, 2, 90).tri([1, 0, 0], [1, 0, 0.1], [1, 0.1, 0], '#fff');
    const q = positions(finish(k2));
    expect(q[0]).toBeCloseTo(1);
    expect(q[2]).toBeCloseTo(1);
  });

  it('detail geometry is dropped on the low tier (drawRange)', () => {
    const kit = new LandmarkKit().box(-1, 1, 0, 1, -1, 1, '#fff');
    kit.detail(() => kit.blob(2, 1, 0, 0.4, '#0f0'));
    const b = finish(kit);
    expect(b.triangles).toBe(MOUND + 10 + 20);
    expect(b.coreTriangles).toBe(MOUND + 10);
    b.setTier('low');
    expect(geometryOf(b).drawRange.count).toBe(b.coreTriangles * 3);
    b.setTier('high');
    expect(geometryOf(b).drawRange.count).toBe(b.triangles * 3);
  });

  it('lift raises the mound top and moves the plate out to the foot of the hill', () => {
    const flat = finish(new LandmarkKit(1, 0), 'A');
    const high = finish(new LandmarkKit(1, 2), 'A');
    expect(flat.baseHeight).toBeCloseTo(LANDMARK_MOUND_HEIGHT);
    expect(high.baseHeight).toBeCloseTo(LANDMARK_MOUND_HEIGHT + 2);
    expect(new LandmarkKit(1, 9).finish('x', { tier: 'high' }).baseHeight).toBeCloseTo(
      LANDMARK_MOUND_HEIGHT + 3,
    );
    const plateZ = (b: LandmarkBuild) => {
      const p = positions(b);
      // The plate is the first block of the buffer (so it can be hidden by a drawRange offset).
      const tail = p.slice(0, LANDMARK_PLATE_TRIANGLES * 9);
      return Math.max(...tail.filter((_, i) => i % 3 === 2));
    };
    expect(plateZ(high)).toBeGreaterThan(plateZ(flat) + 0.5);
  });

  it('setLabelVisible hides the plate with a drawRange offset, on every tier', () => {
    const kit = new LandmarkKit().box(-1, 1, 0, 1, -1, 1, '#fff');
    kit.detail(() => kit.blob(2, 1, 0, 0.4, '#0f0'));
    const b = finish(kit, 'Homestay');
    const range = () => ({ ...geometryOf(b).drawRange });
    const plate = LANDMARK_PLATE_TRIANGLES * 3;
    expect(range()).toEqual({ start: 0, count: b.triangles * 3 });
    b.setLabelVisible(false);
    expect(range()).toEqual({ start: plate, count: b.triangles * 3 - plate });
    b.setTier('low');
    expect(range()).toEqual({ start: plate, count: b.coreTriangles * 3 - plate });
    b.setLabelVisible(true);
    expect(range()).toEqual({ start: 0, count: b.coreTriangles * 3 });
    // No plate: hiding it changes nothing.
    const bare = finish(new LandmarkKit());
    bare.setLabelVisible(false);
    expect(geometryOf(bare).drawRange.start).toBe(0);
  });

  it('windows are deterministic per seed and respect skip', () => {
    const grid = (seed: number, skip?: (c: number, r: number) => boolean) =>
      finish(
        new LandmarkKit(seed).windows({
          origin: [-1, 0.5, 1],
          cols: 6,
          rows: 4,
          cellW: 0.3,
          cellH: 0.4,
          winW: 0.2,
          winH: 0.3,
          dark: '#223',
          skip,
        }),
      );
    expect(positions(grid(5))).toEqual(positions(grid(5)));
    const glow = (b: LandmarkBuild) => Array.from(geometryOf(b).getAttribute('aGlow').array);
    expect(glow(grid(5))).not.toEqual(glow(grid(6)));
    expect(grid(5).triangles).toBe(MOUND + 24 * 2);
    expect(grid(5, (c) => c === 0).triangles).toBe(MOUND + 20 * 2);
  });
});

describe('checkLandmark (plan 16 §2.2)', () => {
  it('accepts a small landmark and the placeholder', () => {
    expect(
      checkLandmark(finish(new LandmarkKit().box(-1, 1, 0, 2, -1, 1, '#fff'), 'A'), 500),
    ).toEqual([]);
    expect(checkLandmark(buildPlaceholder('homestay', 'high', 'Homestay'), 1200)).toEqual([]);
  });

  it('catches every contract break', () => {
    const over = finish(new LandmarkKit().box(-1, 1, 0, 1, -1, 1, '#fff'));
    expect(checkLandmark(over, 50).join()).toMatch(/budget/);
    const tall = finish(new LandmarkKit().box(-1, 1, 0, LANDMARK_MAX_TOP, -1, 1, '#fff'));
    expect(checkLandmark(tall, 9999).join()).toMatch(/LANDMARK_MAX_TOP/);
    const wide = finish(new LandmarkKit().box(-3.9, 3.9, 0.5, 1, -1, 1, '#fff', { faces: 'Z' }));
    expect(checkLandmark(wide, 9999).join()).toMatch(/envelope/);
    const foot = finish(
      new LandmarkKit().box(-3.9, 3.9, 0, 0.1, -1.9, 1.9, '#fff', { faces: 'Y' }),
    );
    expect(checkLandmark(foot, 9999).join()).toMatch(/mound top/);
    const two = finish(new LandmarkKit());
    two.group.add(new Mesh());
    expect(checkLandmark(two, 9999).join()).toMatch(/exactly one Mesh/);
    const none = { ...two, group: new Group() };
    expect(checkLandmark(none, 9999).join()).toMatch(/exactly one Mesh/);
  });
});

describe('landmark registry (plan 16 §5.2)', () => {
  it('falls back to a placeholder when a builder file is missing or mislabelled', () => {
    expect(resolveModule('homestay', {})).toBeNull();
    const wrong = {
      './homestay.ts': {
        SLUG: 'fpt-university' as const,
        TRIANGLE_BUDGET: 10,
        SIGNATURE: [],
        build: () => buildPlaceholder('homestay', 'high', null),
      },
    };
    const warn = console.warn;
    console.warn = () => undefined;
    try {
      expect(resolveModule('homestay', wrong)).toBeNull();
    } finally {
      console.warn = warn;
    }
    const right = { './homestay.ts': { ...wrong['./homestay.ts'], SLUG: 'homestay' as const } };
    expect(resolveModule('homestay', right)).toBe(right['./homestay.ts']);
  });

  it('knows the triangle budget of every landmark', () => {
    expect(LANDMARK_BUDGETS).toEqual({
      'thang-long-capital': 1900,
      'fpt-university': 2200,
      'dai-hoc-cong-doan': 1400,
      'tay-ho-riverview': 1900,
      homestay: 1200,
    });
  });
});
