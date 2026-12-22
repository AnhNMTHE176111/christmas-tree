import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { TOY_FLOAT } from '@/config';
import { getToyMesh, toyDims } from '@/gifts/reveals/toy';
import { toyRadius } from '@/gifts/reveals/toy-geometry';
import {
  solveToyPlacement,
  toyHalfExtents,
  toyTargetY,
  type ToyViewport,
} from '@/gifts/reveals/toy-placement';

describe('toy gift mesh', () => {
  const mesh = getToyMesh();
  const geo = mesh.geometry;

  it('is one cached mesh named gift-toy with one material', () => {
    expect(mesh.name).toBe('gift-toy');
    expect(getToyMesh()).toBe(mesh);
    expect(Array.isArray(mesh.material)).toBe(false);
  });

  it('stays within the triangle budget', () => {
    const tris = (geo.index ? geo.index.count : geo.attributes.position!.count) / 3;
    expect(tris).toBeGreaterThan(3000); // detailed enough for glans + veins
    expect(tris).toBeLessThanOrEqual(8000);
  });

  it('has finite positions and unit-length normals', () => {
    const p = geo.attributes.position!.array;
    const n = geo.attributes.normal!.array;
    for (const v of p) expect(Number.isFinite(v)).toBe(true);
    for (let i = 0; i < n.length; i += 3) {
      const len = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!);
      expect(Number.isFinite(len)).toBe(true);
      expect(len).toBeGreaterThan(0.99);
      expect(len).toBeLessThan(1.01);
    }
  });

  it('is upright, vertically centred and sanely proportioned', () => {
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const size = bb.getSize(new Vector3());
    expect((bb.min.y + bb.max.y) / 2).toBeCloseTo(0, 6);
    expect(size.y).toBeGreaterThan(0.9);
    expect(size.y).toBeLessThan(1.1);
    expect(size.x).toBeLessThan(size.y * 0.5);
    expect(size.z).toBeLessThan(size.y * 0.6);
    const d = toyDims();
    expect(d.halfHeight).toBeCloseTo(size.y / 2, 6);
    expect(d.radiusXZ).toBeGreaterThan(0.1);
    expect(d.radiusXZ).toBeLessThan(0.4);
  });

  it('has a coronal ridge wider than the shaft under it, and raised veins', () => {
    // Dorsal side (φ = 0): sulcus just under the ridge is narrower than the glans rim.
    const rim = Math.max(...[0.785, 0.79, 0.795].map((u) => toyRadius(u, 0)));
    const sulcus = toyRadius(0.772, 0);
    expect(rim - sulcus).toBeGreaterThan(0.012);
    // Around the mid shaft the radius varies (veins) by a visible amount.
    const ring = Array.from({ length: 96 }, (_, j) => toyRadius(0.45, (j / 96) * Math.PI * 2));
    expect(Math.max(...ring) - Math.min(...ring)).toBeGreaterThan(0.012);
    // Rounded tip.
    expect(toyRadius(1, 0)).toBeLessThan(0.01);
  });
});

describe('toy placement', () => {
  const tall: ToyViewport = { width: 430, height: 932, top: 12, panelTop: 770 };
  const small: ToyViewport = { width: 375, height: 667, top: 12, panelTop: 420 };

  it('targets the screen centre when the panel leaves room, sliding up to the free area centre', () => {
    expect(toyTargetY(tall)).toBe(466);
    expect(toyTargetY(small)).toBeCloseTo(420 - 0.25 * 667, 6);
    expect(toyTargetY({ ...small, panelTop: 300 })).toBe((12 + 300) / 2);
    // Continuous around the switch-over point.
    const at = 0.75 * 932;
    expect(toyTargetY({ ...tall, panelTop: at - 1 })).toBeCloseTo(466 - 1, 6);
    expect(toyTargetY({ ...tall, panelTop: 932 })).toBe(466);
  });

  for (const view of [tall, small, { width: 390, height: 844, top: 12, panelTop: 680 }]) {
    it(`${view.width}×${view.height}: centre projects to the target and the toy fits`, () => {
      const cam = new PerspectiveCamera(45, view.width / view.height, 0.1, 100);
      cam.position.set(0.3, 1.5, 5);
      cam.lookAt(0, 0.2, 0);
      const out = new Vector3();
      const dims = toyDims();
      const targetY = toyTargetY(view);
      const scale = solveToyPlacement(
        cam,
        TOY_FLOAT.fit.distance,
        dims,
        view,
        TOY_FLOAT.fit,
        targetY,
        out,
      );
      const ndc = out.clone().project(cam);
      expect(((1 - ndc.y) / 2) * view.height).toBeCloseTo(targetY, 3);
      expect(ndc.x).toBeCloseTo(0, 5);
      // Extents of the spinning, tilted toy stay inside the free area and the screen width.
      const ext = toyHalfExtents(dims, TOY_FLOAT.fit.tilt);
      const topPt = out
        .clone()
        .add(new Vector3(0, ext.h * scale * (1 + TOY_FLOAT.fit.bob), 0))
        .project(cam);
      const botPt = out
        .clone()
        .add(new Vector3(0, -ext.h * scale * (1 + TOY_FLOAT.fit.bob), 0))
        .project(cam);
      const toPx = (y: number) => ((1 - y) / 2) * view.height;
      expect(toPx(topPt.y)).toBeGreaterThan(view.top);
      expect(toPx(botPt.y)).toBeLessThan(view.panelTop);
      expect(scale).toBeGreaterThan(0.05);
    });
  }
});
