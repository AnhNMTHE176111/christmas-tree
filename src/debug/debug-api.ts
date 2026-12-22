import gsap from 'gsap';
import { Box3, type Object3D, Vector3 } from 'three';
import type { SceneHandles } from '@/scene/app-scene';
import type { World } from '@/scene/world';
import type { CameraRig, RigState } from '@/interaction/camera-rig';
import type { Gestures, GestureMode } from '@/interaction/gestures';
import type { Picker, PickResult, ScreenPosition } from '@/interaction/picker';
import type { SwipeDir } from '@/types';
import {
  fontFaceLoaded,
  LED_FONT_FAMILY_NAME,
  type IsolateOptions,
  type LandmarkDebugEntry,
} from '@/scene/landmarks';
import { faceYaw, LANDMARK_IDS, type LandmarkId } from '@/scene/landmarks/layout';
import type { LedLetterInfo } from '@/scene/landmarks/led-sign';
import { LED_FONT_SPEC, LED_LINE1 } from '@/scene/landmarks/led-config';

export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** window.__xmas.landmarks (plan 16 §5.8). */
export interface LandmarksDebug {
  list(): LandmarkDebugEntry[];
  /** Rotate the rig so the landmark sits right behind the tree (+ offset). Stops auto-rotate. */
  faceLandmark(id: LandmarkId, opts?: { offsetDeg?: number; duration?: number }): Promise<void>;
  /** Screen box (CSS px) of the landmark, null while hidden. */
  screenRect(id: LandmarkId): ScreenRect | null;
  /** Screen box (CSS px) of any named scene object (e.g. 'star'), null if missing/hidden. */
  rectOf(name: string): ScreenRect | null;
  isolate(id: LandmarkId | null, opts?: IsolateOptions): void;
  sign(): {
    text: string;
    dotCount: number;
    fontOk: boolean;
    letters: LedLetterInfo[];
  } | null;
  /** Screen box (CSS px) of one line of the sign (1 = arched line, 2 = the name), null if hidden. */
  signLineRect(line: 1 | 2): ScreenRect | null;
  signLevels(): number[];
  setSignTime(t: number | null): void;
}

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
  /** Background ring (plan 16). */
  landmarks: LandmarksDebug;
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
  const landmarks = world.landmarks;
  const box = new Box3();

  /** Projected bounding box of an object (world AABB corners → CSS px). */
  const rectOfObject = (obj: Object3D): ScreenRect | null => {
    let visible = true;
    obj.traverseAncestors((a) => {
      if (!a.visible) visible = false;
    });
    if (!visible || !obj.visible) return null;
    app.root.updateMatrixWorld(true);
    app.camera.updateMatrixWorld();
    box.makeEmpty();
    obj.traverseVisible((o) => {
      const geometry = (
        o as Object3D & { geometry?: { boundingBox: Box3 | null; computeBoundingBox(): void } }
      ).geometry;
      if (!geometry) return;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const b = geometry.boundingBox!.clone().applyMatrix4(o.matrixWorld);
      box.union(b);
    });
    if (box.isEmpty()) return null;
    const rect = app.renderer.domElement.getBoundingClientRect();
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      tmp.set(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      );
      tmp.project(app.camera);
      const sx = rect.left + ((tmp.x + 1) / 2) * rect.width;
      const sy = rect.top + ((1 - tmp.y) / 2) * rect.height;
      x0 = Math.min(x0, sx);
      x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy);
      y1 = Math.max(y1, sy);
    }
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  };

  const landmarksDebug: LandmarksDebug = {
    list: () => landmarks.debug(),
    faceLandmark: async (id, o = {}) => {
      rig.setAutoRotate(false);
      const k = LANDMARK_IDS.indexOf(id);
      if (k < 0) throw new Error(`faceLandmark: unknown landmark "${id}"`);
      const yaw = faceYaw(k, landmarks.getFrontTheta()) + ((o.offsetDeg ?? 0) * Math.PI) / 180;
      await rig.flyTo({ yaw, duration: o.duration ?? 0.6 });
      // Let the ring apply its show/hide for the new yaw before anyone reads it.
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    },
    screenRect: (id) => {
      const entry = landmarks.debug().find((e) => e.id === id);
      if (!entry?.visible) return null;
      return rectOfObject(landmarks.slotObject(id));
    },
    rectOf: (name) => {
      const obj = app.scene.getObjectByName(name);
      return obj ? rectOfObject(obj) : null;
    },
    isolate: (id, o) => landmarks.isolate(id, o),
    sign: () => {
      const s = landmarks.sign();
      if (!s) return null;
      const info = s.info();
      return {
        text: info.text,
        dotCount: info.dotCount,
        fontOk:
          fontFaceLoaded(LED_FONT_FAMILY_NAME) &&
          (document.fonts?.check(LED_FONT_SPEC, info.text) ?? false),
        letters: info.letters.map((l) => ({ ...l, bbox: [...l.bbox] as LedLetterInfo['bbox'] })),
      };
    },
    signLineRect: (line) => {
      const s = landmarks.sign();
      const entry = landmarks.debug()[0];
      if (!s || !entry?.visible) return null;
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const l of s.info().letters) {
        if (l.line !== line) continue;
        x0 = Math.min(x0, l.bbox[0]);
        y0 = Math.min(y0, l.bbox[1]);
        x1 = Math.max(x1, l.bbox[2]);
        y1 = Math.max(y1, l.bbox[3]);
      }
      if (!Number.isFinite(x0)) return null;
      // The arch lowers line 1 towards its ends by up to LED_LINE1.sag.
      if (line === 1) y0 -= LED_LINE1.sag;
      const slot = landmarks.slotObject('led-sign');
      app.root.updateMatrixWorld(true);
      const rect = app.renderer.domElement.getBoundingClientRect();
      let sx0 = Infinity;
      let sy0 = Infinity;
      let sx1 = -Infinity;
      let sy1 = -Infinity;
      for (let i = 0; i < 4; i++) {
        tmp.set(i & 1 ? x1 : x0, i & 2 ? y1 : y0, 0).applyMatrix4(slot.matrixWorld);
        tmp.project(app.camera);
        const sx = rect.left + ((tmp.x + 1) / 2) * rect.width;
        const sy = rect.top + ((1 - tmp.y) / 2) * rect.height;
        sx0 = Math.min(sx0, sx);
        sx1 = Math.max(sx1, sx);
        sy0 = Math.min(sy0, sy);
        sy1 = Math.max(sy1, sy);
      }
      return { x: sx0, y: sy0, width: sx1 - sx0, height: sy1 - sy0 };
    },
    signLevels: () => landmarks.sign()?.levels() ?? [],
    setSignTime: (t) => landmarks.sign()?.setFrozenTime(t),
  };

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
    landmarks: landmarksDebug,
    three: { scene: app.scene, camera: app.camera, renderer: app.renderer },
  };
  window.__xmas = api;
  return api;
}

/** Later milestones add methods (openCard, beginTear, state, reset, ...) through this. */
export function extendDebug(extra: Record<string, unknown>): void {
  if (window.__xmas) Object.assign(window.__xmas, extra);
}
