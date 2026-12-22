import gsap from 'gsap';
import { Vector3 } from 'three';
import type { SceneHandles } from '@/scene/app-scene';
import type { World } from '@/scene/world';
import type { CameraRig, RigState } from '@/interaction/camera-rig';
import type { Gestures, GestureMode } from '@/interaction/gestures';
import type { Picker, PickResult, ScreenPosition } from '@/interaction/picker';
import type { SwipeDir } from '@/types';

/**
 * window.__xmas (plan 11). M0–M2 subset; later milestones extend it via `extendDebug`.
 * Only attached in dev builds or when the URL has ?debug=1.
 */
export interface XmasDebug {
  ready: boolean;
  version: string;
  perf(): { fps: number; drawCalls: number; triangles: number; tier: string };
  rotateTo(yaw: number): void;
  setAnimationSpeed(mult: number): void;
  screenPositionOf(name: string): ScreenPosition;
  faceObject(name: string): Promise<void>;
  /** Extras for e2e (not in plan 11's list but needed to assert gestures). */
  camera(): RigState;
  zoomBy(factor: number): void;
  pickAt(x: number, y: number): Pick<PickResult, 'type' | 'id' | 'name'> | null;
  gestureMode(): GestureMode;
  /** Inject a swipe into the gesture system (respects mode). */
  swipe(dir: SwipeDir): void;
  setStarUnlocked(unlocked: boolean): Promise<void>;
  /** GPU resources three.js holds right now (leak checks, QA perf pass). */
  gpuMemory(): { geometries: number; textures: number; programs: number };
  flags: { reducedMotion: boolean };
  /** Raw handles for ad-hoc inspection in the console / visual probes. */
  three: {
    scene: SceneHandles['scene'];
    camera: SceneHandles['camera'];
    renderer: SceneHandles['renderer'];
  };
  /*
   * Added by M3 in main.ts via extendDebug (typed in tests/e2e/helpers.ts XmasTestApi):
   * state(), reset(), skipStart() (no-op until M5), openCard(id), closeOverlay(), overlayOpen(),
   * starUnlocked(), toast(msg).
   */
  [key: string]: unknown;
}

declare global {
  interface Window {
    __xmas?: XmasDebug;
  }
}

export function debugEnabled(): boolean {
  return import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug');
}

export interface DebugDeps {
  app: SceneHandles;
  world: World;
  rig: CameraRig;
  gestures: Gestures;
  picker: Picker;
  version: string;
  reducedMotion: boolean;
}

export function attachDebug(deps: DebugDeps): XmasDebug | null {
  if (!debugEnabled()) return null;
  const { app, world, rig, gestures, picker } = deps;
  const tmp = new Vector3();

  const api: XmasDebug = {
    ready: false,
    version: deps.version,
    perf: () => ({
      fps: Math.round(app.stats.fps * 10) / 10,
      drawCalls: app.stats.drawCalls,
      triangles: app.stats.triangles,
      tier: world.postfx.getPerfTier(),
    }),
    rotateTo: (yaw) => rig.setYaw(yaw),
    setAnimationSpeed: (mult) => {
      gsap.globalTimeline.timeScale(mult);
    },
    screenPositionOf: (name) => picker.screenPositionOf(name),
    faceObject: async (name) => {
      const obj = app.root.getObjectByName(name);
      if (!obj) throw new Error(`faceObject: no object named "${name}"`);
      app.root.updateMatrixWorld();
      obj.getWorldPosition(tmp);
      app.root.worldToLocal(tmp);
      const theta = Math.atan2(tmp.x, tmp.z);
      await rig.flyTo({ yaw: -theta, duration: 0.4 });
      // The rig's pose reaches the camera in the next app frame; screen positions read right after
      // this resolves must already see the final pose (software GL runs at a few fps).
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    },
    camera: () => rig.getState(),
    zoomBy: (f) => rig.zoomBy(f),
    pickAt: (x, y) => {
      const hit = picker.pickAt(x, y);
      return hit ? { type: hit.type, id: hit.id, name: hit.name } : null;
    },
    gestureMode: () => gestures.getMode(),
    swipe: (dir) => gestures.emit('swipe', { dir, distance: 120, duration: 200 }),
    setStarUnlocked: (u) => world.star.setUnlocked(u),
    gpuMemory: () => ({
      geometries: app.renderer.info.memory.geometries,
      textures: app.renderer.info.memory.textures,
      programs: app.renderer.info.programs?.length ?? 0,
    }),
    flags: { reducedMotion: deps.reducedMotion },
    three: { scene: app.scene, camera: app.camera, renderer: app.renderer },
  };
  window.__xmas = api;
  return api;
}

/** Later milestones add methods (openCard, beginTear, state, reset, ...) through this. */
export function extendDebug(extra: Record<string, unknown>): void {
  if (window.__xmas) Object.assign(window.__xmas, extra);
}
