import {
  type Blending,
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type Object3D,
  PlaneGeometry,
  ShaderMaterial,
  type Sprite,
  type SpriteMaterial,
  type Texture,
  UniformsLib,
  UniformsUtils,
} from 'three';
import type { UvRect } from './gift-textures';

const vertexShader = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aCell;
attribute vec2 aOpacityRot;
varying vec2 vUv;
varying float vOpacity;
void main() {
  // Same maths as THREE.Sprite: screen-aligned quad around the instance centre, world-space size.
  mat4 world = modelMatrix * instanceMatrix;
  vec2 scale = vec2(length(world[0].xyz), length(world[1].xyz));
  vec4 mvPosition = viewMatrix * vec4(world[3].xyz, 1.0);
  float c = cos(aOpacityRot.y);
  float s = sin(aOpacityRot.y);
  vec2 p = position.xy * scale;
  mvPosition.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  gl_Position = projectionMatrix * mvPosition;
  vUv = aCell.xy + uv * aCell.zw;
  vOpacity = aOpacityRot.x;
  #include <fog_vertex>
}
`;

const fragmentShader = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D map;
uniform vec3 diffuse;
varying vec2 vUv;
varying float vOpacity;
void main() {
  vec4 t = texture2D(map, vUv);
  gl_FragColor = vec4(diffuse * t.rgb, t.a * vOpacity);
  #include <fog_fragment>
}
`;

export interface SpriteBatchOptions {
  name: string;
  /** Logic sprites (they keep driving visibility / transform / opacity / rotation). */
  sprites: readonly Sprite[];
  /** Ancestor the batch mesh is added to; every sprite must be a descendant of it. */
  parent: Object3D;
  map: Texture;
  color?: string | number;
  blending: Blending;
  /** Atlas cell of a sprite (null = skip it); default: the whole texture. */
  cellOf?: (sprite: Sprite, index: number) => UvRect | null;
}

export interface SpriteBatch {
  mesh: InstancedMesh;
  /** Copy every visible sprite into the instance buffers. Call once per frame. */
  update(): void;
}

const FULL: UvRect = { u0: 0, v0: 0, u1: 1, v1: 1 };

/**
 * Draws many THREE.Sprite look-alikes in ONE draw call (perf, plan 04 draw-call budget). The
 * original sprites stay in the scene graph as invisible "rigs" (all layers disabled, so the renderer
 * skips them): tweens and flows keep animating `sprite.visible / scale / position` and
 * `material.opacity / rotation` exactly as before, and the batch mirrors them every frame.
 */
export function createSpriteBatch(opts: SpriteBatchOptions): SpriteBatch {
  const n = opts.sprites.length;
  const geo = new PlaneGeometry(1, 1);
  const cell = new InstancedBufferAttribute(new Float32Array(n * 4), 4);
  const opRot = new InstancedBufferAttribute(new Float32Array(n * 2), 2);
  geo.setAttribute('aCell', cell);
  geo.setAttribute('aOpacityRot', opRot);
  const material = new ShaderMaterial({
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      { map: { value: null }, diffuse: { value: new Color(opts.color ?? 0xffffff) } },
    ]),
    vertexShader,
    fragmentShader,
    blending: opts.blending,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  material.uniforms.map!.value = opts.map;
  const mesh = new InstancedMesh(geo, material, n);
  mesh.name = opts.name;
  mesh.frustumCulled = false;
  mesh.count = 0;
  opts.parent.add(mesh);
  for (const s of opts.sprites) s.layers.disableAll();

  const m = new Matrix4();
  /** Sprite matrix relative to `parent`, or null if the sprite or an ancestor is hidden. */
  function localMatrix(s: Sprite): Matrix4 | null {
    if (!s.visible) return null;
    s.updateMatrix();
    m.copy(s.matrix);
    let o = s.parent;
    while (o && o !== opts.parent) {
      if (!o.visible) return null;
      o.updateMatrix();
      m.premultiply(o.matrix);
      o = o.parent;
    }
    return o ? m : null;
  }

  return {
    mesh,
    update() {
      let k = 0;
      for (let i = 0; i < n; i++) {
        const s = opts.sprites[i]!;
        const mat = s.material as SpriteMaterial;
        if (mat.opacity <= 0.001) continue;
        const r = opts.cellOf ? opts.cellOf(s, i) : FULL;
        if (!r) continue;
        const lm = localMatrix(s);
        if (!lm) continue;
        mesh.setMatrixAt(k, lm);
        cell.setXYZW(k, r.u0, r.v0, r.u1 - r.u0, r.v1 - r.v0);
        opRot.setXY(k, mat.opacity, mat.rotation);
        k++;
      }
      if (k > 0 || mesh.count > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        cell.needsUpdate = true;
        opRot.needsUpdate = true;
      }
      mesh.count = k;
    },
  };
}
