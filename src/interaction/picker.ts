import {
  type Intersection,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  SphereGeometry,
  BoxGeometry,
  Vector2,
  Vector3,
} from 'three';
import { HIT_PROXY_SCALE, LAYER_PICKABLE } from '@/config';
import type { PickInfo } from '@/types';

export interface PickResult extends PickInfo {
  /** Object name, e.g. "card:3", "star", "box:box2". */
  name: string;
  /** The pickable root object (the one carrying userData.pick). */
  object: Object3D;
  /** World-space hit point. */
  point: Vector3;
  distance: number;
}

export interface ScreenPosition {
  x: number;
  y: number;
  /** In front of the camera, inside the viewport, and the first pick hit at that pixel. */
  visible: boolean;
}

/** Walk up to the object that owns `userData.pick`. */
function findPickRoot(obj: Object3D | null): Object3D | null {
  let o = obj;
  while (o) {
    if (o.userData.pick) return o;
    o = o.parent;
  }
  return null;
}

/**
 * Create an invisible hit proxy (PICKABLE layer only, never rendered) around a pickable object.
 * `size` is the visible object's extent; the proxy is HIT_PROXY_SCALE× larger (plan 05).
 */
export function addHitProxy(
  parent: Object3D,
  shape: 'box' | 'sphere',
  size: { x: number; y: number; z: number },
  scale = HIT_PROXY_SCALE,
): Mesh {
  const geo =
    shape === 'sphere'
      ? new SphereGeometry((Math.max(size.x, size.y, size.z) / 2) * scale, 12, 8)
      : new BoxGeometry(size.x * scale, size.y * scale, Math.max(size.z * scale, 0.05));
  const proxy = new Mesh(geo, new MeshBasicMaterial({ visible: false }));
  proxy.layers.set(LAYER_PICKABLE);
  proxy.name = `${parent.name}#hit`;
  parent.add(proxy);
  return proxy;
}

/**
 * Raycast picker (plan 05). Only intersects objects on LAYER_PICKABLE (hit proxies); particles and
 * decorations are never picked. Coordinates are CSS px relative to the canvas.
 */
export class Picker {
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly tmp = new Vector3();
  private readonly hits: Intersection[] = [];

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly world: Object3D,
    private readonly canvas: HTMLElement,
  ) {
    this.raycaster.layers.set(LAYER_PICKABLE);
    this.raycaster.params.Points = { threshold: 0 };
  }

  pickAt(x: number, y: number): PickResult | null {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.ndc.set((x / w) * 2 - 1, -(y / h) * 2 + 1);
    this.world.updateMatrixWorld();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    this.hits.length = 0;
    this.raycaster.intersectObject(this.world, true, this.hits);
    for (const hit of this.hits) {
      // Invisible occluders (e.g. the canopy core) block everything behind them.
      if (hit.object.userData.pickOccluder) return null;
      const root = findPickRoot(hit.object);
      if (!root || !root.visible) continue;
      const info = root.userData.pick as PickInfo;
      return {
        type: info.type,
        id: info.id,
        name: root.name,
        object: root,
        point: hit.point.clone(),
        distance: hit.distance,
      };
    }
    return null;
  }

  /** Screen position (CSS px) of a named object's origin, for debug/e2e. */
  screenPositionOf(name: string): ScreenPosition {
    const obj = this.world.getObjectByName(name);
    if (!obj) return { x: -1, y: -1, visible: false };
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.world.updateMatrixWorld();
    this.camera.updateMatrixWorld();
    obj.getWorldPosition(this.tmp);
    this.tmp.project(this.camera);
    const x = (this.tmp.x * 0.5 + 0.5) * w;
    const y = (-this.tmp.y * 0.5 + 0.5) * h;
    const inFront = this.tmp.z > -1 && this.tmp.z < 1;
    const inView = x >= 0 && x <= w && y >= 0 && y <= h;
    let visible = inFront && inView;
    if (visible) {
      const hit = this.pickAt(x, y);
      visible = hit !== null && hit.name === obj.name;
    }
    return { x, y, visible };
  }
}
