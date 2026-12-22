import gsap from 'gsap';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  SpotLight,
} from 'three';
import {
  COLORS,
  LAYER_PICKABLE,
  SCENE_SEED,
  STAR_DEPTH,
  STAR_EMISSIVE_LOCKED,
  STAR_EMISSIVE_UNLOCKED,
  STAR_HALO_LOCKED,
  STAR_HALO_UNLOCKED,
  STAR_HIT_RADIUS,
  STAR_INNER_RADIUS,
  STAR_OUTER_RADIUS,
  STAR_SPARKLES,
  STAR_SPIN_SPEED,
  STAR_TRANSITION_S,
  STAR_Y_OFFSET,
} from '@/config';
import { seededRng } from '@/state/rng';
import type { PickInfo } from '@/types';
import type { SharedUniforms } from './app-scene';
import { TREE_TIP_Y } from './tree-shape';

const sparkleVertex = /* glsl */ `
uniform float uTime;
uniform float uPointScale;
uniform float uOpacity;
attribute vec3 aOrbit; // radius, phase, vertical offset
attribute float aSpeed;
varying float vAlpha;
void main() {
  float a = aOrbit.y + uTime * aSpeed;
  vec3 p = vec3(cos(a) * aOrbit.x, aOrbit.z + 0.08 * sin(uTime * 1.7 + aOrbit.y * 3.0), sin(a) * aOrbit.x);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.5 + 0.5 * sin(uTime * 5.0 + aOrbit.y * 11.0);
  gl_PointSize = max(1.0, 0.05 * (0.6 + tw) * uPointScale / -mv.z);
  vAlpha = uOpacity * tw;
}
`;
const sparkleFragment = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float a = pow(1.0 - d, 2.0) * vAlpha;
  gl_FragColor = vec4(uColor * a * 2.0, 1.0);
}
`;

// Soft billboard glow behind the star (always on, much stronger when unlocked).
const haloVertex = /* glsl */ `
uniform float uSize;
varying vec2 vUv;
void main() {
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
  vUv = uv - 0.5;
}
`;
const haloFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uStrength;
varying vec2 vUv;
void main() {
  float d = length(vUv) * 2.0;
  if (d > 1.0) discard;
  float a = exp(-d * d * 5.0) * (1.0 - d) * uStrength;
  gl_FragColor = vec4(uColor * a, 1.0);
}
`;

export interface StarHandle {
  /** Group named "star", pickable (userData.pick = { type: 'star', id: 10 }). */
  object: Group;
  update(dt: number, time: number): void;
  setUnlocked(unlocked: boolean, animate?: boolean): Promise<void>;
  isUnlocked(): boolean;
  /** Small "no" wiggle used when the star is tapped while locked (plan ux §2b). */
  shake(): void;
}

function starShape(outer: number, inner: number): Shape {
  const shape = new Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

export function createStar(shared: SharedUniforms): StarHandle {
  const geometry = new ExtrudeGeometry(starShape(STAR_OUTER_RADIUS, STAR_INNER_RADIUS), {
    depth: STAR_DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geometry.translate(0, 0, -STAR_DEPTH / 2);
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({
    color: COLORS.gold,
    emissive: new Color(COLORS.gold),
    emissiveIntensity: STAR_EMISSIVE_LOCKED,
    metalness: 0.25,
    roughness: 0.35,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'star-mesh';

  // Sparkles (hidden while locked; drawn always to avoid shader compiles on unlock).
  const rng = seededRng(SCENE_SEED + 31);
  const orbit = new Float32Array(STAR_SPARKLES * 3);
  const speed = new Float32Array(STAR_SPARKLES);
  for (let i = 0; i < STAR_SPARKLES; i++) {
    orbit[i * 3] = 0.25 + rng() * 0.45;
    orbit[i * 3 + 1] = rng() * Math.PI * 2;
    orbit[i * 3 + 2] = (rng() - 0.5) * 0.6;
    speed[i] = (rng() < 0.5 ? -1 : 1) * (0.4 + rng() * 0.8);
  }
  const sparkleGeo = new BufferGeometry();
  sparkleGeo.setAttribute('position', new BufferAttribute(new Float32Array(STAR_SPARKLES * 3), 3));
  sparkleGeo.setAttribute('aOrbit', new BufferAttribute(orbit, 3));
  sparkleGeo.setAttribute('aSpeed', new BufferAttribute(speed, 1));
  const sparkleMat = new ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uPointScale: shared.uPointScale,
      uOpacity: { value: 0 },
      uColor: { value: new Color(COLORS.gold) },
    },
    vertexShader: sparkleVertex,
    fragmentShader: sparkleFragment,
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const sparkles = new Points(sparkleGeo, sparkleMat);
  sparkles.frustumCulled = false;
  sparkles.name = 'star-sparkles';

  // Spot light exists from the start (intensity 0) so unlocking doesn't trigger a recompile.
  const spot = new SpotLight(COLORS.gold, 0, 6, Math.PI / 5, 0.6, 1.2);
  spot.position.set(0, 0.1, 0);
  const spotTarget = new Object3D();
  spotTarget.position.set(0, -4, 0);
  spot.target = spotTarget;

  // Invisible hit proxy on the PICKABLE layer (camera never renders layer 1).
  const proxy = new Mesh(
    new SphereGeometry(STAR_HIT_RADIUS, 12, 8),
    new MeshBasicMaterial({ visible: false }),
  );
  proxy.layers.set(LAYER_PICKABLE);
  proxy.name = 'star-hit';

  const haloMat = new ShaderMaterial({
    uniforms: {
      uSize: { value: STAR_OUTER_RADIUS * 4.5 },
      uColor: { value: new Color(COLORS.gold) },
      uStrength: { value: STAR_HALO_LOCKED },
    },
    vertexShader: haloVertex,
    fragmentShader: haloFragment,
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const halo = new Mesh(new PlaneGeometry(1, 1), haloMat);
  halo.name = 'star-halo';
  halo.frustumCulled = false;
  halo.renderOrder = 4;

  const spinner = new Group();
  spinner.add(mesh);

  const object = new Group();
  object.name = 'star';
  object.userData.pick = { type: 'star', id: 10 } satisfies PickInfo;
  object.position.set(0, TREE_TIP_Y + STAR_Y_OFFSET, 0);
  object.add(halo, spinner, sparkles, spot, spotTarget, proxy);

  let unlocked = false;
  const anim = { glow: 0, pulse: 0 };
  let wiggle = 0;

  return {
    object,
    update(dt, time) {
      spinner.rotation.y = Math.sin(time * STAR_SPIN_SPEED) * 0.5;
      const pulse = 1 + anim.pulse * 0.15 * (1 + Math.sin(time * 3));
      spinner.scale.setScalar(pulse);
      material.emissiveIntensity =
        STAR_EMISSIVE_LOCKED +
        (STAR_EMISSIVE_UNLOCKED - STAR_EMISSIVE_LOCKED) * anim.glow +
        0.08 * Math.sin(time * 2);
      sparkleMat.uniforms.uOpacity!.value = anim.glow;
      haloMat.uniforms.uStrength!.value =
        (STAR_HALO_LOCKED + (STAR_HALO_UNLOCKED - STAR_HALO_LOCKED) * anim.glow) *
        (0.9 + 0.1 * Math.sin(time * 2.3));
      spot.intensity = anim.glow * 8;
      if (wiggle > 0) {
        wiggle = Math.max(0, wiggle - dt);
        spinner.rotation.z = Math.sin(wiggle * 40) * wiggle * 0.8;
      } else {
        spinner.rotation.z = 0;
      }
    },
    setUnlocked(next, animate = true) {
      unlocked = next;
      const to = next ? 1 : 0;
      gsap.killTweensOf(anim);
      if (!animate) {
        anim.glow = to;
        anim.pulse = to;
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        gsap.to(anim, {
          glow: to,
          pulse: to,
          duration: STAR_TRANSITION_S,
          ease: 'power2.out',
          onComplete: () => resolve(),
        });
      });
    },
    isUnlocked: () => unlocked,
    shake() {
      wiggle = 0.45;
    },
  };
}
