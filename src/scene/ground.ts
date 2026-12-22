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
  GROUND_COLOR,
  GROUND_RADIUS,
  MOUNTAIN_LAYERS,
  SCENE_SEED,
  SKY_STAR_RADIUS,
  SKY_GRADIENT,
  SKY_STARS,
} from '@/config';
import { seededRng } from '@/state/rng';
import type { SharedUniforms } from './app-scene';

/** Rendered horizon colour (last sky stop) — fog and mountain bases fade into it. */
const HORIZON = SKY_GRADIENT[SKY_GRADIENT.length - 1]![1];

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

/** Periodic ridge (integer frequencies) so the texture wraps seamlessly around the cylinder. */
function mountainTexture(color: string, snowCap: string, seed: number): CanvasTexture {
  const w = 1024;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const rng = seededRng(SCENE_SEED + seed);
  const waves = Array.from({ length: 6 }, (_, i) => ({
    f: [2, 3, 5, 8, 13, 21][i]!,
    a: [0.32, 0.22, 0.14, 0.08, 0.05, 0.025][i]!,
    p: rng() * Math.PI * 2,
  }));
  const ridge = (x: number) => {
    let v = 0;
    for (const wv of waves) v += wv.a * Math.sin((x / w) * Math.PI * 2 * wv.f + wv.p);
    // Sharpen peaks a little.
    return 0.42 - v * 0.9 + Math.abs(v) * 0.15;
  };
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= w; x += 4) g.lineTo(x, Math.max(0.04, ridge(x)) * h);
  g.lineTo(w, h);
  g.closePath();
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, snowCap);
  grad.addColorStop(0.32, color);
  grad.addColorStop(0.8, color);
  grad.addColorStop(1, HORIZON);
  g.fillStyle = grad;
  g.fill();
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.repeat.x = 2;
  return tex;
}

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
  scene.fog = new Fog(HORIZON, FOG_NEAR, FOG_FAR);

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
  MOUNTAIN_LAYERS.forEach((layer, i) => {
    const mesh = new Mesh(
      new CylinderGeometry(layer.radius, layer.radius, layer.height, 96, 1, true),
      new MeshBasicMaterial({
        map: mountainTexture(layer.color, layer.snowCap, layer.seed),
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

  const ground = new Mesh(
    new CircleGeometry(GROUND_RADIUS, 64),
    new MeshStandardMaterial({ color: new Color(GROUND_COLOR), roughness: 1, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.name = 'ground';
  object.add(ground);

  return { object, update() {} };
}
