import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  NormalBlending,
  Points,
  ShaderMaterial,
} from 'three';
import {
  COLORS,
  SCENE_SEED,
  SNOW_ALPHA,
  SNOW_BOX,
  SNOW_COUNT,
  SNOW_FALL_SPEED,
  SNOW_NEAR_COUNT,
  SNOW_SIZE,
} from '@/config';
import { randRange, seededRng } from '@/state/rng';
import type { PerfTier } from '@/types';
import type { SharedUniforms } from './app-scene';
import { SNOW_NEAR_POLISH } from './polish-config';

// Falling and swaying is done entirely on the GPU: zero CPU work and zero allocations per frame.
const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uPointScale;
uniform float uSize;
uniform float uMinY;
uniform float uHeight;
attribute float aSpeed;
attribute float aPhase;
attribute float aScale;
varying float vFade;
void main() {
  vec3 p = position;
  p.y = mod(p.y - uMinY - uTime * aSpeed, uHeight) + uMinY;
  p.x += sin(uTime * 0.7 + aPhase) * 0.25;
  p.z += cos(uTime * 0.53 + aPhase * 1.3) * 0.25;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  gl_PointSize = max(1.0, aScale * uSize * uPointScale / dist);
  // Fade in at the top of the box, out near the camera and at the far fog.
  float yN = (p.y - uMinY) / uHeight;
  vFade = smoothstep(1.0, 0.85, yN) * smoothstep(0.4, 1.2, dist) * (1.0 - smoothstep(14.0, 22.0, dist));
}
`;
const fragmentShader = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
varying float vFade;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float a = (1.0 - smoothstep(0.2, 1.0, d)) * uAlpha * vFade;
  gl_FragColor = vec4(uColor, a);
}
`;

export interface SnowHandle {
  object: Group;
  /** Near-camera parallax layer; lives in scene space (not rotated with root). */
  nearLayer: Points;
  setTier(tier: PerfTier, reducedMotion?: boolean): void;
  update(time: number): void;
}

function makeLayer(
  shared: SharedUniforms,
  count: number,
  size: number,
  alpha: number,
  box: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number },
  seed: number,
): Points {
  const rng = seededRng(seed);
  const pos = new Float32Array(count * 3);
  const speed = new Float32Array(count);
  const phase = new Float32Array(count);
  const scale = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = randRange(rng, box.minX, box.maxX);
    pos[i * 3 + 1] = randRange(rng, box.minY, box.maxY);
    pos[i * 3 + 2] = randRange(rng, box.minZ, box.maxZ);
    speed[i] = randRange(rng, SNOW_FALL_SPEED[0], SNOW_FALL_SPEED[1]);
    phase[i] = rng() * Math.PI * 2;
    scale[i] = 0.5 + rng();
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('aSpeed', new BufferAttribute(speed, 1));
  geo.setAttribute('aPhase', new BufferAttribute(phase, 1));
  geo.setAttribute('aScale', new BufferAttribute(scale, 1));
  const mat = new ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uPointScale: shared.uPointScale,
      uSize: { value: size },
      uMinY: { value: box.minY },
      uHeight: { value: box.maxY - box.minY },
      uColor: { value: new Color(COLORS.snow) },
      uAlpha: { value: alpha },
    },
    vertexShader,
    fragmentShader,
    blending: NormalBlending,
    transparent: true,
    depthWrite: false,
  });
  const pts = new Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  return pts;
}

export function createSnow(shared: SharedUniforms): SnowHandle {
  const hx = SNOW_BOX.x / 2;
  const hz = SNOW_BOX.z / 2;
  const far = makeLayer(
    shared,
    SNOW_COUNT,
    SNOW_SIZE,
    SNOW_ALPHA,
    { minX: -hx, maxX: hx, minY: -0.3, maxY: SNOW_BOX.y - 0.3, minZ: -hz, maxZ: hz },
    SCENE_SEED + 101,
  );
  far.name = 'snow';
  const near = makeLayer(
    shared,
    SNOW_NEAR_COUNT,
    SNOW_NEAR_POLISH.size,
    SNOW_ALPHA * SNOW_NEAR_POLISH.alphaFactor,
    { minX: -3, maxX: 3, minY: -0.5, maxY: 6, minZ: 2.5, maxZ: 6.5 },
    SCENE_SEED + 202,
  );
  near.name = 'snow-near';

  const object = new Group();
  object.name = 'snow-group';
  object.add(far);

  return {
    object,
    nearLayer: near,
    setTier(tier, reducedMotion = false) {
      const f = tier === 'high' ? 1 : tier === 'mid' ? 0.7 : 0.45;
      const rm = reducedMotion ? 0.5 : 1;
      far.geometry.setDrawRange(0, Math.floor(SNOW_COUNT * f * rm));
      near.geometry.setDrawRange(0, Math.floor(SNOW_NEAR_COUNT * f * rm));
    },
    update() {},
  };
}
