import gsap from 'gsap';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
} from 'three';
import { COLORS, SCENE_SEED, STAR_BURST_PARTICLES, STAR_BURST_S } from '@/config';
import type { SharedUniforms } from '@/scene/app-scene';
import { seededRng } from '@/state/rng';

const vertex = /* glsl */ `
uniform float uProgress;
uniform float uPointScale;
attribute vec3 aDir;
attribute float aSpeed;
varying float vAlpha;
void main() {
  float p = 1.0 - pow(1.0 - uProgress, 3.0);
  vec3 pos = aDir * aSpeed * p + vec3(0.0, -0.35 * uProgress * uProgress, 0.0);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  vAlpha = (1.0 - uProgress) * step(0.001, uProgress);
  gl_PointSize = max(1.0, 0.06 * (1.0 - 0.5 * uProgress) * uPointScale / -mv.z);
}
`;
const fragment = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  gl_FragColor = vec4(uColor * pow(1.0 - d, 1.6) * vAlpha * 2.0, 1.0);
}
`;

export interface StarBurst {
  object: Points;
  play(): Promise<void>;
}

/** 200 gold sparks bursting out of the star when card 10 opens (plan 06). Hidden when idle. */
export function createStarBurst(shared: SharedUniforms): StarBurst {
  const rng = seededRng(SCENE_SEED + 77);
  const n = STAR_BURST_PARTICLES;
  const dir = new Float32Array(n * 3);
  const speed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = rng() * 2 - 1;
    const a = rng() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    dir[i * 3] = Math.cos(a) * s;
    dir[i * 3 + 1] = u;
    dir[i * 3 + 2] = Math.sin(a) * s;
    speed[i] = 0.5 + rng() * 1.1;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aDir', new BufferAttribute(dir, 3));
  geo.setAttribute('aSpeed', new BufferAttribute(speed, 1));
  const uniforms = {
    uProgress: { value: 0 },
    uPointScale: shared.uPointScale,
    uColor: { value: new Color(COLORS.gold) },
  };
  const mat = new ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const object = new Points(geo, mat);
  object.name = 'star-burst';
  object.frustumCulled = false;
  object.visible = false;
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
            duration: STAR_BURST_S,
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
