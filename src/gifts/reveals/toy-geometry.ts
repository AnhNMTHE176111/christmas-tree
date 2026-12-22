import { BufferAttribute, BufferGeometry, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Procedural model of the "18+" toy gift (plan 07, owner feedback 2026-12-22: clear glans with a
 * coronal ridge, visible veins, realistic shape like the reference photo).
 *
 * Built upright in model units (length ≈ 1): flat base at the bottom, glans at the top, a gentle
 * bend toward +Z (dorsal), scrotum on the −Z (ventral) side. One swept surface (shaft + glans +
 * base mound, radius r(u, φ) with vein ridges displaced into it) + two wrinkled lobes, merged into
 * one indexed geometry with position + normal only. Recentred so the spin axis (Y) runs through the
 * shaft root and the bounding box is vertically centred on the origin.
 */

/** Ring vertices around the shaft. */
const RADIAL = 48;
/** Rows along the shaft: fewer on the base, more on the shaft (veins) and most on the glans. */
const ROW_SPANS: Array<[from: number, to: number, rows: number]> = [
  [0, 0.16, 6],
  [0.16, 0.7, 30],
  [0.7, 1, 31],
];
const LENGTH = 1;
/** Dorsal bend of the tip (model units). */
const BEND = 0.075;

const SHAFT_R0 = 0.118;
const SHAFT_R1 = 0.101;
const GLANS_R = 0.117;
const BASE_U = 0.16;
const TAU = Math.PI * 2;

interface Vein {
  u0: number;
  u1: number;
  phi0: number;
  /** Winding (radians per unit u). */
  drift: number;
  wave: number;
  freq: number;
  height: number;
  /** Half-width as arc length (model units). */
  width: number;
}

const VEINS: Vein[] = [
  // Main dorsal vein, long and meandering.
  { u0: 0.12, u1: 0.72, phi0: 0.3, drift: -0.7, wave: 0.16, freq: 17, height: 0.024, width: 0.016 },
  // Branch off the main vein toward the side.
  { u0: 0.36, u1: 0.62, phi0: 0.15, drift: 3.4, wave: 0.06, freq: 22, height: 0.016, width: 0.013 },
  { u0: 0.15, u1: 0.66, phi0: -1.0, drift: 1.3, wave: 0.2, freq: 13, height: 0.021, width: 0.015 },
  { u0: 0.18, u1: 0.6, phi0: 2.05, drift: -1.1, wave: 0.13, freq: 19, height: 0.019, width: 0.015 },
  { u0: 0.3, u1: 0.69, phi0: -2.3, drift: 0.9, wave: 0.11, freq: 15, height: 0.016, width: 0.013 },
];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const gauss = (x: number, s: number) => Math.exp(-(x * x) / (s * s));
/** Signed angle difference wrapped to (−π, π]. */
const dAngle = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Corona position: slanted, further from the tip on the dorsal side (φ = 0) like the real thing. */
const ridgeU = (phi: number) => 0.8 - 0.014 * Math.cos(phi);

/** Radius of the swept surface at length fraction u (0 base … 1 tip) and angle φ (0 = dorsal). */
export function toyRadius(u: number, phi: number): number {
  const ventral = gauss(dAngle(phi, Math.PI), 0.45);
  const ur = ridgeU(phi);
  if (u >= ur) {
    // Glans: a slightly bulbous dome closing at the tip.
    const x = (u - ur) / (LENGTH - ur);
    let r =
      (GLANS_R - 0.012 * ventral) *
      Math.pow(Math.max(0, 1 - Math.pow(x, 2.3)), 0.5) *
      (1 - 0.1 * x);
    // Frenulum notch on the ventral side just past the ridge, and the meatus slit at the tip.
    r -= 0.008 * ventral * gauss(x - 0.1, 0.14);
    r -= 0.006 * smooth(0.8, 1, x) * gauss(Math.sin(phi), 0.25);
    return Math.max(r, 0);
  }
  // Shaft taper (slightly wider sideways), urethral ridge along the ventral side.
  const t = smooth(BASE_U, ur, u);
  let r = SHAFT_R0 + (SHAFT_R1 - SHAFT_R0) * t;
  r *= 1 - 0.035 * Math.cos(2 * phi);
  r +=
    0.005 * gauss(dAngle(phi, Math.PI), 0.28) * smooth(0.15, 0.3, u) * (1 - smooth(0.62, 0.7, u));
  // Base mound: flares out toward the flat base, more on the ventral side (toward the scrotum).
  const b = 1 - smooth(0, BASE_U + 0.06, u);
  r += b * b * (0.04 + 0.06 * Math.max(0, -Math.cos(phi)));
  // Foreskin fold, then the sulcus (notch) right under the coronal ridge.
  r += 0.008 * gauss(u - (ur - 0.045), 0.013);
  r -= 0.008 * (1 - 0.7 * ventral) * gauss(u - (ur - 0.014), 0.008);
  // Frenulum fold: a raised band on the ventral side running into the glans.
  r += 0.007 * ventral * gauss(u - (ur - 0.03), 0.03);
  // Coronal ridge: a sharp rise from the sulcus up to the glans rim.
  // The rim is softer on the ventral side, where it runs into the frenulum.
  r += (GLANS_R - 0.012 * ventral - r) * smooth(ur - 0.013 - 0.008 * ventral, ur, u);
  // Veins: raised ridges that wind along the shaft and fade out at both ends.
  for (const v of VEINS) {
    if (u <= v.u0 || u >= v.u1) continue;
    const k = (u - v.u0) / (v.u1 - v.u0);
    const fade = Math.pow(Math.sin(Math.PI * k), 0.8);
    const pv = v.phi0 + v.drift * (u - v.u0) + v.wave * Math.sin(v.freq * u + v.phi0 * 3);
    const arc = dAngle(phi, pv) * r;
    r += v.height * fade * gauss(arc, v.width);
  }
  return r;
}

/** Centre line: straight from the base, then bending gently toward +Z (dorsal). */
function centre(u: number, out: Vector3): Vector3 {
  const k = smooth(0.2, 1, u);
  return out.set(0, u * LENGTH, BEND * k * k);
}

function rowsU(): number[] {
  const us: number[] = [];
  for (const [a, b, n] of ROW_SPANS) {
    for (let i = us.length ? 1 : 0; i <= n; i++) us.push(a + ((b - a) * i) / n);
  }
  return us;
}

/** Swept surface with a flat cap at the base and a single tip vertex. */
function buildSweep(): BufferGeometry {
  const us = rowsU();
  const positions: number[] = [];
  const indices: number[] = [];
  const c = new Vector3();
  const c2 = new Vector3();
  const tan = new Vector3();
  const nrm = new Vector3();
  const X = new Vector3(1, 0, 0);
  // Base centre (cap fan) = vertex 0.
  positions.push(0, 0, -0.03);
  const ringStart = 1;
  const rings = us.length - 1; // the last u (tip) is a single vertex
  for (let i = 0; i < rings; i++) {
    const u = us[i]!;
    centre(u, c);
    centre(Math.min(1, u + 0.002), c2);
    tan.subVectors(c2, c).normalize();
    nrm.crossVectors(X, tan).normalize(); // in-plane normal: +Z at the straight base
    for (let j = 0; j < RADIAL; j++) {
      const phi = (j / RADIAL) * TAU;
      const r = toyRadius(u, phi);
      const px = c.x + r * Math.sin(phi);
      const py = c.y + r * Math.cos(phi) * nrm.y;
      const pz = c.z + r * Math.cos(phi) * nrm.z;
      positions.push(px, i === 0 ? 0 : py, pz);
    }
  }
  centre(1, c);
  const tip = positions.length / 3;
  positions.push(c.x, c.y + 0.002, c.z);
  // Base cap (faces −Y).
  for (let j = 0; j < RADIAL; j++) {
    const a = ringStart + j;
    const b = ringStart + ((j + 1) % RADIAL);
    indices.push(0, a, b);
  }
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < RADIAL; j++) {
      const a = ringStart + i * RADIAL + j;
      const b = ringStart + i * RADIAL + ((j + 1) % RADIAL);
      const a2 = a + RADIAL;
      const b2 = b + RADIAL;
      indices.push(a, a2, b, b, a2, b2);
    }
  }
  const last = ringStart + (rings - 1) * RADIAL;
  for (let j = 0; j < RADIAL; j++) {
    indices.push(last + j, tip, last + ((j + 1) % RADIAL));
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setIndex(indices);
  // Flat base cap gets a hard edge: its own normals would smear the mound. Kept simple: the base
  // faces away from the camera nearly always (the toy floats upright).
  geo.computeVertexNormals();
  return geo;
}

/** One scrotum lobe: a soft ellipsoid with skin wrinkles, cut flat where it meets the base. */
function buildLobe(side: number): BufferGeometry {
  const sphere = new SphereGeometry(1, 18, 12);
  sphere.deleteAttribute('uv');
  sphere.deleteAttribute('normal');
  // Weld the UV seam so the recomputed normals are smooth across it.
  const g = mergeVertices(sphere);
  sphere.dispose();
  const p = g.attributes.position as BufferAttribute;
  const v = new Vector3();
  // Asymmetry: one lobe a little bigger and lower, like the real thing.
  const big = side < 0 ? 1.06 : 1;
  const sx = 0.115 * big;
  const sy = 0.13 * big;
  const sz = 0.128 * big;
  const cx = side * 0.05;
  const cy = side < 0 ? 0.1 : 0.115;
  const cz = -0.158;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Sag: the lower (−Y) and outer (−Z) part bulges a bit more.
    const sag = 1 + 0.12 * Math.max(0, -v.z) + 0.06 * Math.max(0, -v.y);
    const wrinkle =
      1 +
      0.04 * Math.sin(v.y * 19 + v.x * 7 + side) * Math.sin(v.z * 15 - v.x * 5) +
      0.025 * Math.sin(v.y * 37 + v.z * 11);
    let x = cx + v.x * sx * wrinkle;
    let y = cy + v.y * sy * wrinkle * sag;
    const z = cz + v.z * sz * wrinkle * sag;
    // Lean the lobes slightly away from each other.
    x += side * 0.15 * (y - cy) * 0.3;
    y = Math.max(y, 0); // flat back
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

export interface ToyDims {
  /** Max distance of any vertex from the spin axis (Y). */
  radiusXZ: number;
  /** Half of the bounding box height. */
  halfHeight: number;
}

/** Build the merged toy geometry (model units, length ≈ 1). `userData.dims` holds {@link ToyDims}. */
export function buildToyGeometry(): BufferGeometry {
  const parts = [buildSweep(), buildLobe(-1), buildLobe(1)];
  const geo = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(0, -(bb.min.y + bb.max.y) / 2, 0);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const p = geo.attributes.position as BufferAttribute;
  let rxz = 0;
  for (let i = 0; i < p.count; i++) rxz = Math.max(rxz, Math.hypot(p.getX(i), p.getZ(i)));
  const dims: ToyDims = {
    radiusXZ: rxz,
    halfHeight: (geo.boundingBox!.max.y - geo.boundingBox!.min.y) / 2,
  };
  geo.userData.dims = dims;
  return geo;
}
