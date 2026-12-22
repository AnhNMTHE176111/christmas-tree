import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Fog,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
} from 'three';
import {
  FOG_FAR,
  FOG_NEAR,
  GROUND_RADIUS,
  SCENE_SEED,
  SKY_STAR_RADIUS,
  SKY_GRADIENT,
  SKY_STARS,
} from '@/config';
import { seededRng } from '@/state/rng';
import type { SharedUniforms } from './app-scene';
import {
  GROUND_EDGE_DARKEN,
  GROUND_GLINT,
  GROUND_GLOW,
  NIGHT_FOG_COLOR,
  NIGHT_GROUND_COLOR,
  NIGHT_MOUNTAINS,
} from './polish-config';

/** Fog colour — mountain bases and the far ground fade into it. */
const FOG_COLOR = NIGHT_FOG_COLOR;

function skyTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  for (const [stop, color] of SKY_GRADIENT) grad.addColorStop(stop, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, 2, 256);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

type Ridge = (typeof NIGHT_MOUNTAINS)[number]['ridges'][number];

/**
 * Periodic ridges (integer frequencies) so the texture wraps seamlessly around the cylinder. Several
 * ridges per texture are drawn back to front; each fades into the fog colour toward its base, so the
 * layers read as mountains receding into mist rather than flat bands.
 */
function mountainTexture(ridges: readonly Ridge[], groundAt: number): CanvasTexture {
  const w = 1024;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const freqs = [2, 3, 5, 7, 11, 17, 26, 41, 63];
  const amps = [0.3, 0.22, 0.15, 0.1, 0.07, 0.045, 0.03, 0.018, 0.01];
  for (const ridge of ridges) {
    const rng = seededRng(SCENE_SEED + ridge.seed);
    const waves = freqs.map((f, i) => ({ f, a: amps[i]!, p: rng() * Math.PI * 2 }));
    const height = (x: number) => {
      let v = 0;
      for (const wv of waves) v += wv.a * Math.sin((x / w) * Math.PI * 2 * wv.f + wv.p);
      // Folded noise gives sharper, irregular peaks instead of rounded hills.
      return ridge.level - ridge.amp * (v * 0.7 + (0.35 - Math.abs(v)) * 0.6);
    };
    // Remap so the highest peak sits just under the texture top (clamping made flat plateaus).
    const ys: number[] = [];
    for (let x = 0; x <= w; x += 2) ys.push(height(x));
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const top = Math.max(0.05, lo);
    const k = lo < top ? (hi - top) / (hi - lo) : 1;
    g.beginPath();
    g.moveTo(0, h);
    ys.forEach((y, i) => g.lineTo(i * 2, Math.min(0.98, top + (y - lo) * k) * h));
    g.lineTo(w, h);
    g.closePath();
    // Fully fog-coloured where the ring meets the ground, so there is no hard horizon line.
    const grad = g.createLinearGradient(0, top * h, 0, groundAt * h);
    grad.addColorStop(0, ridge.cap);
    grad.addColorStop(0.15, ridge.color);
    grad.addColorStop(0.45, ridge.color);
    grad.addColorStop(1, FOG_COLOR);
    g.fillStyle = grad;
    g.fill();
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.repeat.x = 2;
  return tex;
}

// Ground: MeshStandardMaterial + a warm light pool under the tree, darker edges and sparse glints.
const groundVertexDecl = /* glsl */ `
varying vec2 vGroundXZ;
`;
const groundFragmentDecl = /* glsl */ `
uniform float uTime;
uniform vec3 uGlowColor;
uniform float uGlowStrength;
uniform float uGlowRadius;
uniform float uEdgeDarken;
uniform vec3 uGlint;
varying vec2 vGroundXZ;
float groundHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
`;
const groundFragmentDiffuse = /* glsl */ `
float gR2 = dot(vGroundXZ, vGroundXZ);
float gPool = exp(-gR2 / (uGlowRadius * uGlowRadius));
diffuseColor.rgb *= mix(uEdgeDarken, 1.0, exp(-gR2 / (uGlowRadius * uGlowRadius * 9.0)));
`;
const groundFragmentEmissive = /* glsl */ `
totalEmissiveRadiance += uGlowColor * (uGlowStrength * gPool);
{
  vec2 cell = floor(vGroundXZ / uGlint.y);
  float h = groundHash(cell);
  if (h < uGlint.x) {
    vec2 c = (cell + 0.5 + 0.35 * (vec2(groundHash(cell + 7.1), groundHash(cell + 3.3)) - 0.5)) * uGlint.y;
    float d = length(vGroundXZ - c) / (uGlint.y * 0.18);
    float tw = 0.5 + 0.5 * sin(uTime * (1.5 + h * 40.0) + h * 300.0);
    totalEmissiveRadiance += vec3(0.8, 0.9, 1.0) * (uGlint.z * tw * max(0.0, 1.0 - d));
  }
}
`;

const starVertex = /* glsl */ `
uniform float uTime;
attribute float aPhase;
attribute float aSize;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize;
  vAlpha = 0.55 + 0.45 * sin(uTime * (0.8 + fract(aPhase) * 1.5) + aPhase);
}
`;
const starFragment = /* glsl */ `
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float a = (1.0 - d) * vAlpha;
  gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * a, 1.0);
}
`;

export interface GroundHandle {
  object: Group;
  update(time: number): void;
}

export function createGround(
  scene: Scene,
  shared: SharedUniforms,
  pixelRatio: number,
): GroundHandle {
  scene.background = skyTexture();
  scene.fog = new Fog(FOG_COLOR, FOG_NEAR, FOG_FAR);

  const object = new Group();
  object.name = 'environment';

  // Sky stars on the upper hemisphere.
  const rng = seededRng(SCENE_SEED + 5);
  const pos = new Float32Array(SKY_STARS * 3);
  const phase = new Float32Array(SKY_STARS);
  const size = new Float32Array(SKY_STARS);
  for (let i = 0; i < SKY_STARS; i++) {
    const az = rng() * Math.PI * 2;
    const el = 0.12 + Math.asin(rng()) * 0.9;
    pos[i * 3] = Math.cos(az) * Math.cos(el) * SKY_STAR_RADIUS;
    pos[i * 3 + 1] = Math.sin(el) * SKY_STAR_RADIUS;
    pos[i * 3 + 2] = Math.sin(az) * Math.cos(el) * SKY_STAR_RADIUS;
    phase[i] = rng() * 100;
    size[i] = (1 + rng() * rng() * 2.5) * pixelRatio;
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute('position', new BufferAttribute(pos, 3));
  starGeo.setAttribute('aPhase', new BufferAttribute(phase, 1));
  starGeo.setAttribute('aSize', new BufferAttribute(size, 1));
  const stars = new Points(
    starGeo,
    new ShaderMaterial({
      uniforms: { uTime: shared.uTime },
      vertexShader: starVertex,
      fragmentShader: starFragment,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  stars.name = 'sky-stars';
  stars.renderOrder = -3;
  stars.frustumCulled = false;
  object.add(stars);

  // Mountain rings (cylinders seen from inside) so they work from every yaw.
  NIGHT_MOUNTAINS.forEach((layer, i) => {
    const mesh = new Mesh(
      new CylinderGeometry(layer.radius, layer.radius, layer.height, 96, 1, true),
      new MeshBasicMaterial({
        map: mountainTexture(layer.ridges, (layer.base + layer.height) / layer.height),
        transparent: true,
        side: BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    mesh.position.y = layer.base + layer.height / 2;
    mesh.rotation.y = i * 1.3;
    mesh.renderOrder = -2 + i * 0.5;
    mesh.name = `mountains-${i}`;
    object.add(mesh);
  });

  const groundMat = new MeshStandardMaterial({
    color: new Color(NIGHT_GROUND_COLOR),
    roughness: 1,
    metalness: 0,
  });
  const glowColor = new Color(GROUND_GLOW.color);
  groundMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.uniforms.uGlowColor = { value: glowColor };
    shader.uniforms.uGlowStrength = { value: GROUND_GLOW.strength };
    shader.uniforms.uGlowRadius = { value: GROUND_GLOW.radius };
    shader.uniforms.uEdgeDarken = { value: GROUND_EDGE_DARKEN };
    shader.uniforms.uGlint = {
      value: [GROUND_GLINT.density, GROUND_GLINT.cell, GROUND_GLINT.strength],
    };
    shader.vertexShader = groundVertexDecl + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vGroundXZ = position.xy;',
    );
    shader.fragmentShader = (groundFragmentDecl + shader.fragmentShader)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + groundFragmentDiffuse)
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n' + groundFragmentEmissive,
      );
  };
  const ground = new Mesh(new CircleGeometry(GROUND_RADIUS, 64), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.name = 'ground';
  object.add(ground);

  return { object, update() {} };
}
