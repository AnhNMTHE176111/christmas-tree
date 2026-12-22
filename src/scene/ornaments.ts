import {
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  type Camera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { STAR_Y_OFFSET } from '@/config';
import type { PerfTier } from '@/types';
import type { SharedUniforms } from './app-scene';
import {
  BAUBLE_CAP,
  BAUBLE_GLOSS,
  BAUBLE_MATTE,
  BAUBLE_SEGMENTS,
  BAUBLE_SELF_LIGHT,
  BAUBLE_SELF_LIGHT_LOW,
  BOW_COLORS,
  BOW_SATIN,
  BOW_SELF_LIGHT,
  BOW_WIDTH,
  ORNAMENT_CARD_CLEARANCE,
  ORNAMENT_COUNTS,
  ORNAMENT_ENV_BLUR,
  ORNAMENT_HIDE_FACING,
  ORNAMENT_MAX_COUNTS,
  SNOWFLAKE_COLOR,
  SNOWFLAKE_SPARKLE,
  SNOWFLAKE_TILT_UP,
  STAR_BOW_OFFSET,
  STAR_BOW_SCALE,
} from './ornament-config';
import {
  cardExclusions,
  layoutOrnaments,
  pointExclusions,
  type CardLike,
  type OrnamentLayout,
  type Vec3,
} from './ornament-layout';
import { createBowGeometry, createSnowflakeTexture } from './ornament-textures';
import { TREE_TIP_Y } from './tree-shape';

/**
 * Tree decorations (plan 14): glossy + matte baubles with gold caps, canvas snowflakes and satin
 * bows (one big red bow under the star). 5 instanced draw calls in total. Not pickable (layer 0
 * only), so taps on cards / star / boxes go straight through.
 */
export interface OrnamentsHandle {
  object: Group;
  update(time: number): void;
  setTier(tier: PerfTier): void;
  /**
   * Build the reflection map (PMREM of a RoomEnvironment, ~0.5 s of main thread incl. its shader
   * compile). Deferred so it runs as a preload step after the start screen painted, not at boot.
   */
  buildEnv(): void;
  /** Re-deal the ornaments so none sits within ORNAMENT_CARD_CLEARANCE of a card or its string. */
  excludeCards(cards: readonly CardLike[]): void;
  /** Extra point exclusions (replaces the previous point list). */
  excludeNear(points: readonly Vec3[], radius?: number): void;
  /** Currently drawn instance counts (debug / tests). */
  counts(): { baubles: number; snowflakes: number; bows: number };
  layout(): Readonly<OrnamentLayout>;
}

export interface OrnamentsOptions {
  renderer: WebGLRenderer;
  shared: SharedUniforms;
  /** Used to turn the bow under the star toward the viewer. */
  camera: Camera;
  /** Hanging cards to keep clear of (can also be set later with excludeCards). */
  cards?: readonly CardLike[];
  tier?: PerfTier;
}

// Shrink ornaments as they turn to the far side of the tree (the additive particle canopy doesn't
// hide them). Inserted after <begin_vertex>; `transformed` is the instance-local vertex.
const shrinkChunk = /* glsl */ `
#ifdef USE_INSTANCING
{
  vec4 ornC = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 ornOut = ornC.xz - modelMatrix[3].xz;
  float ornL = length(ornOut);
  float ornFacing = 1.0;
  if (ornL > 0.12) ornFacing = dot(vec3(ornOut.x, 0.0, ornOut.y) / ornL, normalize(cameraPosition - ornC.xyz));
  transformed *= smoothstep(uHideFacing.x, uHideFacing.y, ornFacing);
}
#endif
`;

interface PatchUniforms {
  uHideFacing: { value: Vector2 };
  uSelfLight: { value: number };
}

/** Standard material + far-side shrink + albedo-proportional self light. */
function ornamentMaterial(
  params: ConstructorParameters<typeof MeshStandardMaterial>[0],
  hide: { value: Vector2 },
  selfLight: number,
): { material: MeshStandardMaterial; uniforms: PatchUniforms } {
  const material = new MeshStandardMaterial(params);
  const uniforms: PatchUniforms = { uHideFacing: hide, uSelfLight: { value: selfLight } };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHideFacing = uniforms.uHideFacing;
    shader.uniforms.uSelfLight = uniforms.uSelfLight;
    shader.vertexShader =
      'uniform vec2 uHideFacing;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n' + shrinkChunk,
      );
    shader.fragmentShader =
      'uniform float uSelfLight;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * uSelfLight;',
      );
  };
  return { material, uniforms };
}

const snowVertex = /* glsl */ `
uniform float uTime;
uniform vec2 uHideFacing;
uniform vec3 uSparkle; // base, amplitude, speed
attribute float aPhase;
attribute float aSpin;
varying vec2 vUv;
varying float vBright;
void main() {
  vec4 c = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 o = c.xz - modelMatrix[3].xz;
  float facing = dot(vec3(o.x, 0.0, o.y) / max(length(o), 1e-4), normalize(cameraPosition - c.xyz));
  float s = smoothstep(uHideFacing.x, uHideFacing.y, facing);
  float a = aPhase + uTime * aSpin;
  float ca = cos(a);
  float sa = sin(a);
  vec3 p = vec3(ca * position.x - sa * position.y, sa * position.x + ca * position.y, 0.0) * s;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
  vUv = uv;
  float tw = sin(uTime * uSparkle.z + aPhase * 3.0);
  // A short brighter glint now and then on top of the slow sparkle.
  float glint = pow(max(0.0, sin(uTime * 0.9 + aPhase * 7.0)), 24.0);
  vBright = (uSparkle.x + uSparkle.y * tw + 0.5 * glint) * mix(0.6, 1.0, smoothstep(-0.1, 0.5, facing));
}
`;
const snowFragment = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uColor;
varying vec2 vUv;
varying float vBright;
void main() {
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.03) discard;
  gl_FragColor = vec4(uColor * vBright, t.a);
}
`;

export function createOrnaments(opts: OrnamentsOptions): OrnamentsHandle {
  const hide = { value: new Vector2(ORNAMENT_HIDE_FACING[0], ORNAMENT_HIDE_FACING[1]) };

  // Reflection map for the ornament materials only (scene.environment stays untouched). Built by
  // buildEnv() (preload task); until then the materials render without it.
  let envMap: Texture | null = null;

  const gloss = ornamentMaterial(
    {
      color: 0xffffff,
      metalness: BAUBLE_GLOSS.metalness,
      roughness: BAUBLE_GLOSS.roughness,
      envMapIntensity: BAUBLE_GLOSS.envIntensity,
    },
    hide,
    BAUBLE_SELF_LIGHT,
  );
  const matte = ornamentMaterial(
    {
      color: 0xffffff,
      metalness: BAUBLE_MATTE.metalness,
      roughness: BAUBLE_MATTE.roughness,
      envMapIntensity: BAUBLE_MATTE.envIntensity,
    },
    hide,
    BAUBLE_SELF_LIGHT,
  );
  const cap = ornamentMaterial(
    { color: BAUBLE_CAP.color, metalness: 0.9, roughness: 0.3, envMapIntensity: 1 },
    hide,
    BAUBLE_SELF_LIGHT,
  );
  const satin = ornamentMaterial(
    {
      color: 0xffffff,
      metalness: BOW_SATIN.metalness,
      roughness: BOW_SATIN.roughness,
      envMapIntensity: BOW_SATIN.envIntensity,
      side: DoubleSide,
    },
    hide,
    BOW_SELF_LIGHT,
  );
  const litMaterials = [gloss, matte, cap, satin];

  const max = ORNAMENT_MAX_COUNTS;
  const sphere = new SphereGeometry(1, BAUBLE_SEGMENTS.width, BAUBLE_SEGMENTS.height);
  const glossMesh = new InstancedMesh(sphere, gloss.material, max.baubles);
  glossMesh.name = 'ornament-baubles';
  const matteMesh = new InstancedMesh(sphere, matte.material, max.baubles);
  matteMesh.name = 'ornament-baubles-matte';
  const capMesh = new InstancedMesh(new CylinderGeometry(1, 1, 1, 10), cap.material, max.baubles);
  capMesh.name = 'ornament-caps';
  const bowMesh = new InstancedMesh(createBowGeometry(), satin.material, max.bows + 1);
  bowMesh.name = 'ornament-bows';

  const snowTexture = createSnowflakeTexture();
  const snowGeo = new PlaneGeometry(1, 1);
  const snowPhase = new InstancedBufferAttribute(new Float32Array(max.snowflakes), 1);
  const snowSpin = new InstancedBufferAttribute(new Float32Array(max.snowflakes), 1);
  snowGeo.setAttribute('aPhase', snowPhase);
  snowGeo.setAttribute('aSpin', snowSpin);
  const snowMat = new ShaderMaterial({
    uniforms: {
      uTime: opts.shared.uTime,
      uHideFacing: hide,
      uSparkle: {
        value: new Vector3(SNOWFLAKE_SPARKLE.base, SNOWFLAKE_SPARKLE.amp, SNOWFLAKE_SPARKLE.speed),
      },
      uMap: { value: snowTexture },
      uColor: { value: new Color(SNOWFLAKE_COLOR) },
    },
    vertexShader: snowVertex,
    fragmentShader: snowFragment,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
  const snowMesh = new InstancedMesh(snowGeo, snowMat, max.snowflakes);
  snowMesh.name = 'ornament-snowflakes';
  // After the additive tree particles so flakes sit on top of the glow.
  snowMesh.renderOrder = 2.5;

  const meshes = [glossMesh, matteMesh, capMesh, bowMesh, snowMesh];
  for (const m of meshes) {
    m.frustumCulled = false; // instances span the whole tree; skip per-frame bounds work
    m.matrixAutoUpdate = false;
  }

  const object = new Group();
  object.name = 'ornaments';
  object.add(...meshes);

  // ---- Instance data
  const m4 = new Matrix4();
  const q = new Quaternion();
  const e = new Euler();
  const pos = new Vector3();
  const scl = new Vector3();
  const col = new Color();

  let cardCaps = opts.cards ? cardExclusions(opts.cards) : [];
  let pointCaps: ReturnType<typeof pointExclusions> = [];
  let layout: OrnamentLayout = { baubles: [], snowflakes: [], bows: [] };
  /** Per tier: [gloss, matte] instance counts for the first N baubles. */
  let baubleSplit: Record<PerfTier, [number, number]> = { high: [0, 0], mid: [0, 0], low: [0, 0] };
  let tier: PerfTier = opts.tier ?? 'high';

  function rebuild() {
    layout = layoutOrnaments([...cardCaps, ...pointCaps]);
    let g = 0;
    let mt = 0;
    const splitAt = new Map<number, [number, number]>();
    layout.baubles.forEach((b, i) => {
      e.set(0, b.site.theta, 0, 'YXZ');
      q.setFromEuler(e);
      pos.set(b.x, b.y, b.z);
      scl.setScalar(b.radius);
      m4.compose(pos, q, scl);
      col.set(b.color).multiplyScalar(b.shade);
      const mesh = b.matte ? matteMesh : glossMesh;
      const idx = b.matte ? mt++ : g++;
      mesh.setMatrixAt(idx, m4);
      mesh.setColorAt(idx, col);
      // Gold cap on top.
      const h = b.radius * BAUBLE_CAP.height;
      pos.set(b.x, b.y + b.radius * 0.9 + h / 2, b.z);
      scl.set(b.radius * BAUBLE_CAP.radius, h, b.radius * BAUBLE_CAP.radius);
      m4.compose(pos, q, scl);
      capMesh.setMatrixAt(i, m4);
      splitAt.set(i + 1, [g, mt]);
    });
    const split = (n: number): [number, number] =>
      splitAt.get(Math.min(n, layout.baubles.length)) ?? [0, 0];
    baubleSplit = {
      high: split(ORNAMENT_COUNTS.high.baubles),
      mid: split(ORNAMENT_COUNTS.mid.baubles),
      low: split(ORNAMENT_COUNTS.low.baubles),
    };

    layout.snowflakes.forEach((s, i) => {
      e.set(-SNOWFLAKE_TILT_UP, s.theta, 0, 'YXZ');
      q.setFromEuler(e);
      const out = 0.03;
      pos.set(s.x + Math.sin(s.theta) * out, s.y, s.z + Math.cos(s.theta) * out);
      scl.set(s.size, s.size, 1);
      m4.compose(pos, q, scl);
      snowMesh.setMatrixAt(i, m4);
      snowPhase.setX(i, s.phase);
      snowSpin.setX(i, s.spin);
    });
    snowPhase.needsUpdate = true;
    snowSpin.needsUpdate = true;

    // Bow 0 is the big one under the star (placed in update()); branch bows follow.
    col.set(BOW_COLORS.red);
    bowMesh.setColorAt(0, col);
    layout.bows.forEach((w, i) => {
      e.set(-0.08, w.theta, w.roll, 'YXZ');
      q.setFromEuler(e);
      const out = 0.035;
      pos.set(w.x + Math.sin(w.theta) * out, w.y, w.z + Math.cos(w.theta) * out);
      scl.setScalar(w.width);
      m4.compose(pos, q, scl);
      bowMesh.setMatrixAt(i + 1, m4);
      col.set(w.color);
      bowMesh.setColorAt(i + 1, col);
    });
    starBowAngle = NaN; // force re-placing the star bow

    for (const m of meshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    applyCounts();
  }

  function applyCounts() {
    const c = ORNAMENT_COUNTS[tier];
    const [g, mt] = baubleSplit[tier];
    glossMesh.count = g;
    matteMesh.count = mt;
    capMesh.count = g + mt;
    snowMesh.count = Math.min(c.snowflakes, layout.snowflakes.length);
    bowMesh.count = 1 + Math.min(c.bows, layout.bows.length);
  }

  let envWanted = true;
  let envApplied: Texture | null | undefined;
  function setEnv(want: boolean) {
    envWanted = want;
    const tex = want ? envMap : null;
    if (tex === envApplied) return;
    envApplied = tex;
    const on = tex !== null;
    for (const { material, uniforms } of litMaterials) {
      material.envMap = tex;
      material.needsUpdate = true;
      if (material !== satin.material)
        uniforms.uSelfLight.value = on ? BAUBLE_SELF_LIGHT : BAUBLE_SELF_LIGHT_LOW;
      else uniforms.uSelfLight.value = on ? BOW_SELF_LIGHT : BAUBLE_SELF_LIGHT_LOW;
    }
  }

  // ---- Star bow: always turned toward the viewer (cylindrical billboard around the tree axis).
  const starBowY = TREE_TIP_Y + STAR_Y_OFFSET - STAR_BOW_OFFSET.down;
  const camLocal = new Vector3();
  let starBowAngle = NaN;
  function placeStarBow() {
    bowMesh.updateWorldMatrix(true, false);
    opts.camera.getWorldPosition(camLocal);
    bowMesh.worldToLocal(camLocal);
    const a = Math.atan2(camLocal.x, camLocal.z);
    if (Math.abs(a - starBowAngle) < 1e-3) return;
    starBowAngle = a;
    e.set(-0.1, a, 0, 'YXZ');
    q.setFromEuler(e);
    pos.set(Math.sin(a) * STAR_BOW_OFFSET.forward, starBowY, Math.cos(a) * STAR_BOW_OFFSET.forward);
    scl.setScalar(BOW_WIDTH * STAR_BOW_SCALE);
    m4.compose(pos, q, scl);
    bowMesh.setMatrixAt(0, m4);
    bowMesh.instanceMatrix.needsUpdate = true;
  }

  rebuild();
  setEnv(tier !== 'low');

  return {
    object,
    update() {
      placeStarBow();
    },
    setTier(next) {
      tier = next;
      setEnv(next !== 'low');
      applyCounts();
    },
    buildEnv() {
      if (envMap) return;
      const pmrem = new PMREMGenerator(opts.renderer);
      const room = new RoomEnvironment();
      envMap = pmrem.fromScene(room, ORNAMENT_ENV_BLUR).texture;
      room.dispose();
      pmrem.dispose();
      setEnv(envWanted);
    },
    excludeCards(cards) {
      cardCaps = cardExclusions(cards);
      rebuild();
    },
    excludeNear(points, radius = ORNAMENT_CARD_CLEARANCE) {
      pointCaps = pointExclusions(points, radius);
      rebuild();
    },
    counts: () => ({
      baubles: glossMesh.count + matteMesh.count,
      snowflakes: snowMesh.count,
      bows: bowMesh.count,
    }),
    layout: () => layout,
  };
}
