import gsap from 'gsap';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  Vector3,
} from 'three';
import {
  COLORS,
  LAYER_PICKABLE,
  SCENE_SEED,
  STAR_DEPTH,
  STAR_HIT_RADIUS,
  STAR_INNER_RADIUS,
  STAR_OUTER_RADIUS,
  STAR_SPARKLES,
  STAR_SPIN_SPEED,
  STAR_TRANSITION_S,
  STAR_Y_OFFSET,
} from '@/config';
import { TOP_CARD_ID } from '@/content';
import { seededRng } from '@/state/rng';
import type { PickInfo } from '@/types';
import type { SharedUniforms } from './app-scene';
import { STAR_POLISH } from './polish-config';
import { TREE_TIP_Y } from './tree-shape';

const sparkleVertex = /* glsl */ `
uniform float uTime;
uniform float uPointScale;
uniform float uOpacity;
uniform float uShare;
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
  // Only a seeded share of the sparkles is visible (a few while locked, all once unlocked).
  float visible = step(fract(aOrbit.y * 7.31), uShare);
  vAlpha = uOpacity * tw * visible;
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
uniform float uRays;
uniform float uTime;
varying vec2 vUv;
void main() {
  float d = length(vUv) * 2.0;
  if (d > 1.0) discard;
  // Soft core + wide falloff gives the star volume; a slowly turning 4-point flare makes it sparkle.
  float core = exp(-d * d * 14.0);
  float wide = exp(-d * d * 4.0) * (1.0 - d);
  float ang = uTime * 0.15;
  vec2 r = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * vUv * 2.0;
  float rays = (exp(-abs(r.x) * 60.0) + exp(-abs(r.y) * 60.0)) * (1.0 - smoothstep(0.0, 1.0, d));
  vec2 r2 = mat2(0.7071, -0.7071, 0.7071, 0.7071) * r;
  rays += 0.4 * (exp(-abs(r2.x) * 90.0) + exp(-abs(r2.y) * 90.0)) * (1.0 - smoothstep(0.0, 0.6, d));
  float tw = 0.75 + 0.25 * sin(uTime * 2.7);
  float a = (core * 0.4 + wide * 0.75 + rays * uRays * tw) * uStrength;
  gl_FragColor = vec4(uColor * a, 1.0);
}
`;

export interface StarHandle {
  /** Group named "star", pickable (userData.pick = { type: 'star', id: TOP_CARD_ID }). */
  object: Group;
  update(dt: number, time: number): void;
  setUnlocked(unlocked: boolean, animate?: boolean): Promise<void>;
  isUnlocked(): boolean;
  /** Small "no" wiggle used when the star is tapped while locked (plan ux §2b). */
  shake(): void;
}

/**
 * Faceted 3D star: the classic "double pyramid" shape (raised centre on both sides, 10-point outline
 * at z = 0) with flat-shaded facets, so each arm catches the light differently instead of reading as
 * a flat cut-out.
 */
function facetedStarGeometry(outer: number, inner: number, depth: number): BufferGeometry {
  const ring: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    ring.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const pos: number[] = [];
  for (let i = 0; i < 10; i++) {
    const [ax, ay] = ring[i]!;
    const [bx, by] = ring[(i + 1) % 10]!;
    pos.push(0, 0, depth, ax, ay, 0, bx, by, 0); // front (CCW seen from +z)
    pos.push(0, 0, -depth, bx, by, 0, ax, ay, 0); // back
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals(); // non-indexed → flat facet normals
  return g;
}

// Emissive shaping: facets turned toward the camera glow more, the arm tips less → reads as 3D.
const starEmissiveChunk = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance *= (0.55 + 0.6 * pow(abs(normal.z), 1.5)) * mix(1.15, 0.7, smoothstep(0.05, 0.3, length(vStarXY)));
`;

export function createStar(shared: SharedUniforms): StarHandle {
  const geometry = facetedStarGeometry(STAR_OUTER_RADIUS, STAR_INNER_RADIUS, STAR_DEPTH * 1.6);
  const material = new MeshStandardMaterial({
    color: COLORS.gold,
    // Slightly deeper emissive than the albedo keeps the star gold (not white) under ACES.
    emissive: new Color(COLORS.gold).lerp(new Color(COLORS.goldDeep), 0.4),
    emissiveIntensity: STAR_POLISH.emissiveLocked,
    metalness: 0.35,
    roughness: 0.3,
    flatShading: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec2 vStarXY;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vStarXY = position.xy;',
    );
    shader.fragmentShader =
      'varying vec2 vStarXY;\n' +
      shader.fragmentShader.replace('#include <emissivemap_fragment>', starEmissiveChunk);
  };
  const mesh = new Mesh(geometry, material);
  mesh.name = 'star-mesh';

  // Sparkles: a few twinkle while locked, all of them once unlocked (always drawn: no recompiles).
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
      uOpacity: { value: STAR_POLISH.sparkleLockedOpacity },
      uShare: { value: STAR_POLISH.sparkleLockedShare },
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
      uSize: { value: STAR_OUTER_RADIUS * STAR_POLISH.haloSize },
      uColor: { value: new Color(COLORS.gold) },
      uStrength: { value: STAR_POLISH.haloLocked },
      uRays: { value: STAR_POLISH.rays },
      uTime: shared.uTime,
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
  object.userData.pick = { type: 'star', id: TOP_CARD_ID } satisfies PickInfo;
  object.position.set(0, TREE_TIP_Y + STAR_Y_OFFSET, 0);
  object.add(halo, spinner, sparkles, spot, spotTarget, proxy);

  let unlocked = false;
  const anim = { glow: 0, pulse: 0 };
  let wiggle = 0;

  // Camera distance (measured while rendering; used next frame) dims the unlocked glow up close so
  // the star doesn't wash out the frame when the camera flies to the top card.
  let camDist: number = STAR_POLISH.farDist;
  const camPos = new Vector3();
  const starPos = new Vector3();
  mesh.onBeforeRender = (_r, _s, camera) => {
    camPos.setFromMatrixPosition(camera.matrixWorld);
    starPos.setFromMatrixPosition(object.matrixWorld);
    camDist = camPos.distanceTo(starPos);
  };

  return {
    object,
    update(dt, time) {
      spinner.rotation.y = Math.sin(time * STAR_SPIN_SPEED) * 0.5;
      const pulse = 1 + anim.pulse * 0.15 * (1 + Math.sin(time * 3));
      spinner.scale.setScalar(pulse);
      const P = STAR_POLISH;
      const near = Math.min(1, Math.max(0, (camDist - P.nearDist) / (P.farDist - P.nearDist)));
      // 1 far away → closeFactor up close; only applied to the unlocked extra glow.
      const close = P.closeFactor + (1 - P.closeFactor) * near * near * (3 - 2 * near);
      material.emissiveIntensity =
        P.emissiveLocked +
        (P.emissiveUnlocked * close - P.emissiveLocked) * anim.glow +
        0.08 * Math.sin(time * 2);
      sparkleMat.uniforms.uOpacity!.value =
        P.sparkleLockedOpacity + (1 - P.sparkleLockedOpacity) * anim.glow;
      sparkleMat.uniforms.uShare!.value = P.sparkleLockedShare + (1 - P.sparkleLockedShare) * anim.glow;
      haloMat.uniforms.uStrength!.value =
        (P.haloLocked + (P.haloUnlocked * close - P.haloLocked) * anim.glow) *
        (0.9 + 0.1 * Math.sin(time * 2.3));
      spot.intensity = anim.glow * 8 * close;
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
