import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Points,
  ShaderMaterial,
} from 'three';
import {
  COLORS,
  SCENE_SEED,
  TREE_FOLIAGE_BOTTOM,
  TREE_FROST_COLOR,
  TREE_HEIGHT,
  TREE_INNER_CONE_COLOR,
  TREE_INNER_CONE_OPACITY,
  TREE_INNER_CONE_RADIUS,
  TREE_INNER_SHARE,
  TREE_INTENSITY,
  TREE_PARTICLES,
  TREE_PARTICLE_SIZE,
  TREE_RADIUS,
  TREE_RIM_SHARE,
  TREE_TIERS,
  TRUNK_COLOR,
  TRUNK_HEIGHT,
  TRUNK_RADIUS,
} from '@/config';
import { seededRng } from '@/state/rng';
import type { SharedUniforms } from './app-scene';
import { tierFraction, treeEnvelopeAt, treeRadiusAt } from './tree-shape';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uPointScale;
uniform float uSize;
uniform float uIntensity;
uniform vec3 uPine;
uniform vec3 uPineLight;
uniform vec3 uFrost;
attribute float aSize;
attribute float aPhase;
attribute float aColorMix;
attribute float aFrost;
attribute float aBright;
varying vec3 vColor;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.0, aSize * uSize * uPointScale / -mv.z);
  float twinkle = 0.75 + 0.25 * sin(uTime * 2.0 + aPhase);
  vec3 col = mix(uPine, uPineLight, aColorMix);
  col = mix(col, uFrost, aFrost);
  vColor = col * twinkle * uIntensity * aBright;
}
`;

const fragmentShader = /* glsl */ `
varying vec3 vColor;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  // Bright pin-point core with a soft falloff: reads as a tiny light, not a blob.
  float a = pow(1.0 - d, 2.4) + 0.8 * (1.0 - smoothstep(0.0, 0.3, d));
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;

const coneVertex = /* glsl */ `
varying float vFacing;
varying float vY;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vFacing = abs(dot(n, normalize(-mv.xyz)));
  vY = uv.y;
  gl_Position = projectionMatrix * mv;
}
`;
const coneFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vFacing;
varying float vY;
void main() {
  float a = uOpacity * smoothstep(0.15, 0.75, vFacing) * smoothstep(0.0, 0.08, vY);
  // Slightly lighter toward the centre line, darker at the rim: a hint of volume.
  gl_FragColor = vec4(uColor * (0.6 + 0.6 * vFacing), a);
}
`;

export interface TreeHandle {
  object: Group;
  update(time: number): void;
}

function linearColor(hex: string): Color {
  // Color() with a hex string converts sRGB -> linear working space.
  return new Color(hex);
}

export function createTree(shared: SharedUniforms): TreeHandle {
  const rng = seededRng(SCENE_SEED);
  const n = TREE_PARTICLES;
  const positions = new Float32Array(n * 3);
  const sizes = new Float32Array(n);
  const phases = new Float32Array(n);
  const colorMix = new Float32Array(n);
  const frost = new Float32Array(n);
  const bright = new Float32Array(n);
  const foliageH = TREE_HEIGHT - TREE_FOLIAGE_BOTTOM;
  const tierH = foliageH / TREE_TIERS;
  const innerCount = Math.floor(n * TREE_INNER_SHARE);

  const rimCount = Math.floor(n * TREE_RIM_SHARE);
  for (let i = 0; i < n; i++) {
    const inner = i < innerCount;
    const rimP = !inner && i < innerCount + rimCount;
    // Sample height with density ∝ envelope radius (≈ uniform over the cone surface).
    let y = 0;
    for (let tries = 0; tries < 12; tries++) {
      y = TREE_FOLIAGE_BOTTOM + rng() * foliageH;
      if (rng() * TREE_RADIUS <= treeEnvelopeAt(y) + 0.05) break;
    }
    if (rimP) {
      // Snap to the flared bottom edge of the tier this y falls in.
      const tier = Math.floor(((y - TREE_FOLIAGE_BOTTOM) / foliageH) * TREE_TIERS);
      y = TREE_FOLIAGE_BOTTOM + tier * tierH + rng() * tierH * 0.05;
    }
    const f = tierFraction(y);
    const r = treeRadiusAt(y);
    const theta = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.6;
    // Most outer particles hug the surface so the tier silhouettes read clearly.
    const shell = !inner && rng() < 0.7;
    const k = inner
      ? 0.15 + 0.4 * rng()
      : rimP
        ? 0.97 + 0.06 * rng()
        : shell
          ? 0.86 + 0.14 * Math.sqrt(rng())
          : 0.55 + 0.31 * rng();
    const rho = r * k;
    // Skirts droop a little at their flared bottom.
    const droop = Math.pow(1 - f, 3) * k * k * tierH * 0.18;
    positions[i * 3] = Math.cos(theta) * rho;
    positions[i * 3 + 1] = y - droop;
    positions[i * 3 + 2] = Math.sin(theta) * rho;

    phases[i] = rng() * Math.PI * 2;
    // The band tucked under the next skirt is in shadow → dark gap that separates tiers.
    const shadow = 1 - 0.6 * smooth(0.55, 1, f);
    if (inner) {
      sizes[i] = 0.6 + 0.5 * rng();
      colorMix[i] = 0.1 * rng();
      frost[i] = 0;
      bright[i] = 0.45 * shadow;
    } else if (rimP) {
      sizes[i] = 0.9 + 0.6 * rng();
      colorMix[i] = 0.8 + 0.2 * rng();
      frost[i] = 0.55 + 0.45 * rng();
      bright[i] = 1.25;
    } else {
      sizes[i] = 0.6 + 1.0 * rng();
      // Lighter green toward the outside and toward the skirt edge.
      colorMix[i] = Math.min(1, 0.2 + 0.5 * k * rng() + 0.35 * (1 - f));
      const rim = Math.max(0, (k - 0.85) / 0.15);
      frost[i] = Math.min(1, rim * (1 - f) * 0.6 * rng());
      bright[i] = (0.75 + 0.35 * rng()) * shadow;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new BufferAttribute(phases, 1));
  geometry.setAttribute('aColorMix', new BufferAttribute(colorMix, 1));
  geometry.setAttribute('aFrost', new BufferAttribute(frost, 1));
  geometry.setAttribute('aBright', new BufferAttribute(bright, 1));
  geometry.computeBoundingSphere();

  const material = new ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uPointScale: shared.uPointScale,
      uSize: { value: TREE_PARTICLE_SIZE },
      uIntensity: { value: TREE_INTENSITY },
      uPine: { value: linearColor(COLORS.pine) },
      uPineLight: { value: linearColor(COLORS.pineLight) },
      uFrost: { value: linearColor(TREE_FROST_COLOR) },
    },
    vertexShader,
    fragmentShader,
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });

  const points = new Points(geometry, material);
  points.name = 'tree-particles';
  points.renderOrder = 2;

  // Dark inner cone so back-facing particles don't shine through (keeps the tiers readable).
  // Fresnel fade: solid facing the camera, transparent at the silhouette so no hard cone edge shows.
  const innerCone = new Mesh(
    new ConeGeometry(TREE_RADIUS * TREE_INNER_CONE_RADIUS, foliageH * 0.98, 32, 1, true),
    new ShaderMaterial({
      uniforms: {
        uColor: { value: linearColor(TREE_INNER_CONE_COLOR) },
        uOpacity: { value: TREE_INNER_CONE_OPACITY },
      },
      vertexShader: coneVertex,
      fragmentShader: coneFragment,
      transparent: true,
      depthWrite: true,
    }),
  );
  innerCone.position.y = TREE_FOLIAGE_BOTTOM + (foliageH * 0.98) / 2;
  innerCone.name = 'tree-inner-cone';
  innerCone.renderOrder = 1;

  const trunk = new Mesh(
    new CylinderGeometry(TRUNK_RADIUS * 0.8, TRUNK_RADIUS, TRUNK_HEIGHT, 12),
    new MeshStandardMaterial({ color: TRUNK_COLOR, roughness: 0.9 }),
  );
  trunk.position.y = TRUNK_HEIGHT / 2;
  trunk.name = 'tree-trunk';

  const object = new Group();
  object.name = 'tree';
  object.add(trunk, innerCone, points);

  return {
    object,
    // Time comes from the shared uniform; nothing to do per frame (no allocations).
    update() {},
  };
}
