import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  Matrix4,
  PlaneGeometry,
  PointLight,
  ShaderMaterial,
} from 'three';
import {
  HEMI_LIGHT,
  LIGHT_COUNT,
  LIGHT_HALO_SCALE,
  LIGHT_INTENSITY,
  LIGHT_OFFSET,
  LIGHT_PALETTE,
  LIGHT_SIZE,
  LIGHT_TURNS,
  LIGHT_WIRE_COLOR,
  LIGHT_WIRE_OPACITY,
  SCENE_SEED,
  TREE_FOLIAGE_BOTTOM,
  TREE_HEIGHT,
  TREE_POINT_LIGHT,
} from '@/config';
import { seededRng } from '@/state/rng';
import type { SharedUniforms } from './app-scene';
import { treeRadiusAt } from './tree-shape';

const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uSize;
attribute vec3 aColor;
attribute float aPhase;
varying vec2 vUv;
varying vec3 vColor;

vec3 hueShift(vec3 c, float a) {
  // Rodrigues rotation around the grey axis.
  const vec3 k = vec3(0.57735);
  float cosA = cos(a);
  return c * cosA + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cosA);
}

void main() {
  // Billboard: instance centre in view space, quad offset in screen-aligned plane.
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
  vUv = uv - 0.5;
  float pulse = 0.6 + 0.4 * sin(uTime * 3.0 + aPhase);
  vColor = hueShift(aColor, 0.087 * sin(uTime * 0.6 + aPhase * 1.7)) * pulse;
}
`;

const fragmentShader = /* glsl */ `
uniform float uIntensity;
uniform float uHaloScale;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  float d = length(vUv) * 2.0;           // 0 centre .. 1 quad edge
  if (d > 1.0) discard;
  float bulbR = 1.0 / uHaloScale;
  float core = 1.0 - smoothstep(bulbR * 0.35, bulbR, d);
  float halo = exp(-d * d * 9.0) * 0.55;
  vec3 col = vColor * (core * uIntensity + halo) + vec3(core * core * 0.6);
  gl_FragColor = vec4(col, 1.0);
}
`;

export interface LightsHandle {
  object: Group;
  /** Spiral position of light i in tree-local coordinates (for future decorations). */
  spiralPoint(s: number, out: { x: number; y: number; z: number }): void;
  update(time: number): void;
}

function pickPaletteColor(r: number): string {
  const total = LIGHT_PALETTE.reduce((a, p) => a + p.weight, 0);
  let acc = 0;
  for (const p of LIGHT_PALETTE) {
    acc += p.weight / total;
    if (r <= acc) return p.color;
  }
  return LIGHT_PALETTE[0]!.color;
}

/** s in [0, 1]: 0 = tip, 1 = bottom. */
function spiral(s: number, out: { x: number; y: number; z: number }, offset = LIGHT_OFFSET) {
  const theta = s * LIGHT_TURNS * Math.PI * 2;
  const yTop = TREE_HEIGHT - 0.15;
  const yBottom = TREE_FOLIAGE_BOTTOM + 0.05;
  const y = yTop - (yTop - yBottom) * s;
  const rho = treeRadiusAt(y) * offset;
  out.x = Math.cos(theta) * rho;
  out.y = y;
  out.z = Math.sin(theta) * rho;
}

export function createLights(shared: SharedUniforms): LightsHandle {
  const rng = seededRng(SCENE_SEED + 7);
  const n = LIGHT_COUNT;
  const quad = new PlaneGeometry(1, 1);
  const colors = new Float32Array(n * 3);
  const phases = new Float32Array(n);
  const material = new ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uSize: { value: LIGHT_SIZE * LIGHT_HALO_SCALE },
      uIntensity: { value: LIGHT_INTENSITY },
      uHaloScale: { value: LIGHT_HALO_SCALE },
    },
    vertexShader,
    fragmentShader,
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const mesh = new InstancedMesh(quad, material, n);
  mesh.name = 'string-lights';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;

  const m = new Matrix4();
  const p = { x: 0, y: 0, z: 0 };
  const c = new Color();
  // Lights are spaced evenly along the arc length (approximated by sampling the spiral densely).
  const samples = 2000;
  const cumulative = new Float32Array(samples + 1);
  let prev = { x: 0, y: 0, z: 0 };
  spiral(0, prev);
  for (let i = 1; i <= samples; i++) {
    const q = { x: 0, y: 0, z: 0 };
    spiral(i / samples, q);
    cumulative[i] = cumulative[i - 1]! + Math.hypot(q.x - prev.x, q.y - prev.y, q.z - prev.z);
    prev = q;
  }
  const totalLen = cumulative[samples]!;
  let cursor = 0;
  for (let i = 0; i < n; i++) {
    const target = ((i + 0.5) / n) * totalLen;
    while (cursor < samples && cumulative[cursor + 1]! < target) cursor++;
    spiral(cursor / samples, p);
    m.makeTranslation(p.x, p.y, p.z);
    mesh.setMatrixAt(i, m);
    c.set(pickPaletteColor(rng()));
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    phases[i] = rng() * Math.PI * 2;
  }
  mesh.instanceMatrix.needsUpdate = true;
  quad.setAttribute('aColor', new InstancedBufferAttribute(colors, 3));
  quad.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));

  // Thin "wire" following the spiral.
  const wirePts: number[] = [];
  for (let i = 0; i <= 600; i++) {
    spiral(i / 600, p, LIGHT_OFFSET - 0.01);
    wirePts.push(p.x, p.y, p.z);
  }
  const wireGeo = new BufferGeometry();
  wireGeo.setAttribute('position', new Float32BufferAttribute(wirePts, 3));
  const wire = new Line(
    wireGeo,
    new LineBasicMaterial({
      color: LIGHT_WIRE_COLOR,
      transparent: true,
      opacity: LIGHT_WIRE_OPACITY,
      depthWrite: false,
    }),
  );
  wire.name = 'light-wire';

  const warm = new PointLight(
    TREE_POINT_LIGHT.color,
    TREE_POINT_LIGHT.intensity,
    TREE_POINT_LIGHT.distance,
    TREE_POINT_LIGHT.decay,
  );
  warm.position.set(0, TREE_POINT_LIGHT.y, 0);
  warm.name = 'tree-warm-light';

  const hemi = new HemisphereLight(HEMI_LIGHT.sky, HEMI_LIGHT.ground, HEMI_LIGHT.intensity);
  hemi.name = 'hemi-light';

  const object = new Group();
  object.name = 'lights';
  object.add(mesh, wire, warm, hemi);

  return {
    object,
    spiralPoint: (s, out) => spiral(s, out),
    update() {},
  };
}
