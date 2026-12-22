import gsap from 'gsap';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  NormalBlending,
  Points,
  ShaderMaterial,
} from 'three';
import { COLORS, SCENE_SEED } from '@/config';
import type { SharedUniforms } from '@/scene/app-scene';
import { seededRng } from '@/state/rng';

const vertex = /* glsl */ `
uniform float uProgress;
uniform float uDuration;
uniform float uPointScale;
uniform float uSize;
attribute vec3 aVel;
attribute vec3 aColor;
attribute float aPhase;
varying vec3 vColor;
varying float vAlpha;
varying float vSpin;
void main() {
  float t = uProgress * uDuration;
  // Ballistic arc with air drag: fast burst, then a slow flutter down.
  float drag = 1.0 - exp(-t * 2.2);
  vec3 pos = aVel * drag / 2.2 + vec3(0.0, -0.55 * t * t, 0.0);
  pos.x += 0.05 * sin(t * 6.0 + aPhase);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  vColor = aColor;
  vAlpha = step(0.0001, uProgress) * (1.0 - smoothstep(0.7, 1.0, uProgress));
  vSpin = t * 7.0 + aPhase;
  gl_PointSize = max(1.0, uSize * uPointScale / -mv.z);
}
`;
const fragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vSpin;
void main() {
  // A paper square tumbling: its apparent width oscillates.
  vec2 p = gl_PointCoord - 0.5;
  float w = 0.18 + 0.32 * abs(sin(vSpin));
  if (abs(p.x) > w || abs(p.y) > 0.32) discard;
  float shade = 0.75 + 0.25 * abs(cos(vSpin));
  gl_FragColor = vec4(vColor * shade, vAlpha);
}
`;

export interface Confetti3D {
  object: Points;
  /** Burst from the object's current position. */
  play(): Promise<void>;
}

export interface ConfettiOptions {
  count: number;
  duration: number;
  speed: [number, number];
  /** World-space size of one piece. */
  size?: number;
  /** Horizontal spread of the launch cone (0 = straight up, 1 = wide). */
  spread?: number;
  seed?: number;
}

/** Red / gold / white paper confetti as one Points draw call (plan 07). Hidden when idle. */
export function createConfetti3D(shared: SharedUniforms, opts: ConfettiOptions): Confetti3D {
  const rng = seededRng(SCENE_SEED + (opts.seed ?? 311));
  const n = opts.count;
  const vel = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const phase = new Float32Array(n);
  const palette = [COLORS.red, COLORS.gold, COLORS.snow, COLORS.redDeep, COLORS.pineLight].map(
    (c) => new Color(c),
  );
  const spread = opts.spread ?? 0.75;
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const h = spread * Math.sqrt(rng());
    const s = opts.speed[0] + (opts.speed[1] - opts.speed[0]) * rng();
    vel[i * 3] = Math.cos(a) * h * s;
    vel[i * 3 + 1] = (1.0 - h * 0.5) * s * 1.4;
    vel[i * 3 + 2] = Math.sin(a) * h * s;
    const c = palette[i % palette.length]!;
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
    phase[i] = rng() * Math.PI * 2;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aVel', new BufferAttribute(vel, 3));
  geo.setAttribute('aColor', new BufferAttribute(col, 3));
  geo.setAttribute('aPhase', new BufferAttribute(phase, 1));
  const uniforms = {
    uProgress: { value: 0 },
    uDuration: { value: opts.duration },
    uPointScale: shared.uPointScale,
    uSize: { value: opts.size ?? 0.05 },
  };
  const mat = new ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    blending: NormalBlending,
    transparent: true,
    depthWrite: false,
  });
  const object = new Points(geo, mat);
  object.frustumCulled = false;
  object.visible = false;
  object.renderOrder = 5;
  return {
    object,
    play() {
      object.visible = true;
      gsap.killTweensOf(uniforms.uProgress);
      return new Promise((resolve) => {
        gsap.fromTo(
          uniforms.uProgress,
          { value: 0 },
          {
            value: 1,
            duration: opts.duration,
            ease: 'none',
            onComplete: () => {
              object.visible = false;
              resolve();
            },
          },
        );
      });
    },
  };
}
