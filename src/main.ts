import './ui/styles/base.css';
import { version } from '../package.json';
import { Controller } from '@/interaction/controller';
import { CameraRig } from '@/interaction/camera-rig';
import { Gestures } from '@/interaction/gestures';
import { Picker } from '@/interaction/picker';
import { createAppScene } from '@/scene/app-scene';
import { buildWorld } from '@/scene/world';
import { attachDebug } from '@/debug/debug-api';
import { STRINGS } from '@/ui/strings';
import type { PerfTier } from '@/types';

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Minimal fallback; plan 10 (M5) replaces this with the full fallback listing all wishes. */
function showFallback(): void {
  const el = document.createElement('div');
  el.className = 'fallback';
  el.dataset.testid = 'fallback';
  el.textContent = STRINGS.webglFallback;
  document.body.appendChild(el);
}

/** Block browser-level zoom gestures that ignore touch-action on some Safari versions (plan 01). */
function lockBrowserGestures(): void {
  const prevent = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', prevent, { passive: false });
  document.addEventListener('gesturechange', prevent, { passive: false });
  document.addEventListener('dblclick', prevent, { passive: false });
}

function parseForcedTier(): PerfTier | undefined {
  const t = new URLSearchParams(window.location.search).get('tier');
  return t === 'high' || t === 'mid' || t === 'low' ? t : undefined;
}

function boot(): void {
  lockBrowserGestures();
  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  if (!canvas || !hasWebGL()) {
    showFallback();
    return;
  }

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const app = createAppScene(canvas);
  const rig = new CameraRig(app.camera, app.root);
  rig.setAutoRotate(!reducedMotion);
  app.onResize(() => rig.handleResize());
  // Rig runs first each frame so every object sees the final camera of this frame.
  app.tick((dt) => rig.update(dt));

  const world = buildWorld(app, { reducedMotion, forcedTier: parseForcedTier() });

  const gestures = new Gestures(canvas);
  const picker = new Picker(app.camera, app.root, canvas);
  const controller = new Controller({ gestures, rig, picker, star: world.star, reducedMotion });
  void controller; // M3/M4 call controller.setHandlers(...) and controller.setOverlayOpen(...)

  const debug = attachDebug({ app, world, rig, gestures, picker, version, reducedMotion });

  // TODO(M5): the start screen (plan 10) gates the experience here: preload assets with progress,
  // wait for "Chạm để mở" (unlocks audio), then run the intro camera fly-in. Until then we boot
  // straight into the scene.
  app.start();
  if (debug) {
    // Ready after the first frame has actually rendered (shaders compiled).
    requestAnimationFrame(() => requestAnimationFrame(() => (debug.ready = true)));
  }
}

boot();
