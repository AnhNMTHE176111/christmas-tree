import {
  ACESFilmicToneMapping,
  Clock,
  Group,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import {
  CAMERA_FAR,
  CAMERA_FOV,
  CAMERA_NEAR,
  COLORS,
  MAX_DPR,
  TONE_MAPPING_EXPOSURE,
} from '@/config';

export type TickFn = (dt: number, time: number) => void;

/** Uniform objects shared by every custom shader (mutated in place, never reallocated). */
export interface SharedUniforms {
  uTime: { value: number };
  /** Converts world-space point size to pixels: drawingBufferHeight / (2 * tan(fov / 2)). */
  uPointScale: { value: number };
}

export interface FrameStats {
  fps: number;
  drawCalls: number;
  triangles: number;
}

export interface SceneHandles {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  /** Everything that belongs to the "world" hangs here; the camera rig rotates it around Y. */
  root: Group;
  shared: SharedUniforms;
  /** Register a per-frame callback; returns an unsubscribe function. Callbacks run before render. */
  tick(cb: TickFn): () => void;
  /** Replace the final render call (postfx installs its composer here). */
  setRenderFn(fn: () => void): void;
  onResize(cb: (width: number, height: number) => void): void;
  setPixelRatio(dpr: number): void;
  readonly stats: FrameStats;
  start(): void;
  stop(): void;
  /** Elapsed scene time in seconds. */
  time(): number;
}

export function createAppScene(canvas: HTMLCanvasElement): SceneHandles {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false, // bloom softens edges; MSAA is wasted on the composer target
    powerPreference: 'high-performance',
    alpha: false,
    stencil: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = TONE_MAPPING_EXPOSURE;
  renderer.setClearColor(COLORS.bgMid, 1);
  // Composer renders several passes per frame; we reset info ourselves once per frame.
  renderer.info.autoReset = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(CAMERA_FOV, 1, CAMERA_NEAR, CAMERA_FAR);
  scene.add(camera);
  const root = new Group();
  root.name = 'root';
  scene.add(root);

  const shared: SharedUniforms = { uTime: { value: 0 }, uPointScale: { value: 1 } };
  const ticks: TickFn[] = [];
  const resizeCbs: Array<(w: number, h: number) => void> = [];
  const stats: FrameStats = { fps: 60, drawCalls: 0, triangles: 0 };
  const clock = new Clock(false);
  let renderFn = () => renderer.render(scene, camera);
  let rafId = 0;
  let elapsed = 0;
  let fpsAccumTime = 0;
  let fpsAccumFrames = 0;

  function resize() {
    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const bufferH = h * renderer.getPixelRatio();
    shared.uPointScale.value = bufferH / (2 * Math.tan((CAMERA_FOV * Math.PI) / 360));
    for (const cb of resizeCbs) cb(w, h);
  }

  function frame() {
    rafId = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.1);
    elapsed += dt;
    shared.uTime.value = elapsed;
    for (let i = 0; i < ticks.length; i++) ticks[i]!(dt, elapsed);
    renderer.info.reset();
    renderFn();
    stats.drawCalls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
    fpsAccumTime += dt;
    fpsAccumFrames++;
    if (fpsAccumTime >= 0.5) {
      stats.fps = fpsAccumFrames / fpsAccumTime;
      fpsAccumTime = 0;
      fpsAccumFrames = 0;
    }
  }

  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  resize();

  return {
    renderer,
    scene,
    camera,
    root,
    shared,
    stats,
    tick(cb) {
      ticks.push(cb);
      return () => {
        const i = ticks.indexOf(cb);
        if (i >= 0) ticks.splice(i, 1);
      };
    },
    setRenderFn(fn) {
      renderFn = fn;
    },
    onResize(cb) {
      resizeCbs.push(cb);
      cb(
        renderer.domElement.clientWidth || window.innerWidth,
        renderer.domElement.clientHeight || window.innerHeight,
      );
    },
    setPixelRatio(dpr) {
      renderer.setPixelRatio(Math.min(dpr, MAX_DPR));
      resize();
    },
    start() {
      if (rafId) return;
      clock.start();
      rafId = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(rafId);
      rafId = 0;
      clock.stop();
    },
    time: () => elapsed,
  };
}
