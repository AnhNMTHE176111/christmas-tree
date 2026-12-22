import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SNOWFLAKE_TEXTURE_SIZE } from './ornament-config';

/**
 * Six-arm ice crystal drawn on a canvas (white on transparent). Each arm has two pairs of side
 * branches and a small diamond tip; a soft shadow gives a faint frosted glow.
 */
export function createSnowflakeTexture(size = SNOWFLAKE_TEXTURE_SIZE): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const c = size / 2;
  const R = size * 0.46;
  g.translate(c, c);
  g.strokeStyle = '#ffffff';
  g.fillStyle = '#ffffff';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.shadowColor = 'rgba(220, 235, 255, 0.9)';
  g.shadowBlur = size * 0.04;

  for (let k = 0; k < 6; k++) {
    g.save();
    g.rotate((k * Math.PI) / 3);
    // Main arm.
    g.lineWidth = size * 0.05;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -R * 0.86);
    g.stroke();
    // Side branches (pairs at ±55°).
    const branches: Array<[number, number, number]> = [
      [0.34, 0.3, 0.042],
      [0.6, 0.22, 0.036],
    ];
    for (const [at, len, w] of branches) {
      g.lineWidth = size * w;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(0, -R * at);
        g.lineTo(s * Math.sin(0.96) * R * len, -R * at - Math.cos(0.96) * R * len);
        g.stroke();
      }
    }
    // Diamond tip.
    g.beginPath();
    g.moveTo(0, -R);
    g.lineTo(R * 0.07, -R * 0.88);
    g.lineTo(0, -R * 0.78);
    g.lineTo(-R * 0.07, -R * 0.88);
    g.closePath();
    g.fill();
    g.restore();
  }
  // Hexagonal centre with a hollow core.
  g.lineWidth = size * 0.035;
  g.beginPath();
  for (let k = 0; k <= 6; k++) {
    const a = (k * Math.PI) / 3 + Math.PI / 6;
    const x = Math.cos(a) * R * 0.17;
    const y = Math.sin(a) * R * 0.17;
    if (k === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 2;
  return texture;
}

/**
 * Satin bow, unit width (≈ −0.5..0.5 in x), knot at the origin, front facing +z:
 * two flattened loops, two V-cut tails hanging down and splaying out, and a knot. Extent in y is
 * about +0.28 (loops) to −0.56 (tail ends). All parts merged into one indexed geometry.
 */
export function createBowGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];

  for (const s of [-1, 1]) {
    // Loop: a fat torus squashed flat in depth (the satin face looks at the viewer), pinched toward
    // the knot so it reads as a teardrop ribbon loop rather than a ring.
    const loop = new TorusGeometry(0.17, 0.1, 8, 28);
    const lp = loop.attributes.position!;
    for (let i = 0; i < lp.count; i++) {
      const x = lp.getX(i);
      const k = Math.min(1, Math.max(0, (s * x + 0.27) / 0.54)); // 0 at the knot side → 1 outside
      const pinch = 0.35 + 0.65 * Math.sin(k * Math.PI * 0.5 + 0.25);
      // Front face bulges a little in the middle of the loop, flat at the pinch.
      lp.setXYZ(i, x * 1.1, lp.getY(i) * 0.78 * pinch, lp.getZ(i) * 0.26 * (0.6 + 0.4 * pinch));
    }
    loop.computeVertexNormals();
    loop.rotateZ(s * 0.3);
    loop.translate(s * 0.27, 0.06, -0.01);
    parts.push(loop);

    // Tail: a ribbon strip that hangs from the knot, splays out and curls back at the end.
    const tail = new PlaneGeometry(0.17, 0.5, 2, 8);
    const pos = tail.attributes.position!;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i) - 0.25; // top edge at y = 0
      const t = -y / 0.5; // 0 at knot → 1 at the end
      // V notch in the end: the middle bottom vertex moves up.
      if (t > 0.99 && Math.abs(x) < 1e-6) y += 0.07;
      // Slight waviness and a backward curl.
      const z = -0.06 * t * t + 0.015 * Math.sin(t * 6);
      x += s * (0.04 + 0.22 * t); // splay outward
      pos.setXYZ(i, x, y, z);
    }
    tail.rotateZ(s * 0.12);
    tail.computeVertexNormals();
    parts.push(tail);
  }

  const knot = new SphereGeometry(0.085, 10, 8);
  knot.scale(1.15, 1, 0.75);
  knot.translate(0, 0.02, 0.025);
  parts.push(knot);

  // mergeGeometries needs identical attribute sets.
  for (const p of parts) {
    for (const name of Object.keys(p.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') p.deleteAttribute(name);
    }
    if (!p.attributes.uv) {
      p.setAttribute(
        'uv',
        new Float32BufferAttribute(new Float32Array(p.attributes.position!.count * 2), 2),
      );
    }
  }
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('bow geometry merge failed');
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}
