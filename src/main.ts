import './ui/styles/base.css';
import { version } from '../package.json';
import { Controller } from '@/interaction/controller';
import { CameraRig } from '@/interaction/camera-rig';
import { Gestures } from '@/interaction/gestures';
import { Picker } from '@/interaction/picker';
import { createAppScene } from '@/scene/app-scene';
import { buildWorld } from '@/scene/world';
import { attachDebug, extendDebug } from '@/debug/debug-api';
import { content, validateContent } from '@/content';
import { createCards3D } from '@/cards/cards-3d';
import { createCardsFlow } from '@/cards/cards-flow';
import { createStarBurst } from '@/cards/star-burst';
import { createStore, defaultStorage, handleResetQuery } from '@/state/store';
import { createDragHint } from '@/ui/hint';
import { createToast } from '@/ui/toast';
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
  if (import.meta.env.DEV) {
    const problems = validateContent(content);
    if (problems.length) console.warn('[xmas] content problems:', problems);
  }
  const storage = defaultStorage();
  handleResetQuery(storage);
  const store = createStore(content, { storage });
  window.addEventListener('pagehide', () => store.flush());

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

  // ---- Cards (plan 06)
  const cards3d = createCards3D({
    seed: store.get().seed,
    viewedCards: store.get().viewedCards,
    shared: app.shared,
    camera: app.camera,
    reducedMotion,
  });
  app.root.add(cards3d.group);
  app.tick((dt, time) => cards3d.update(dt, time));
  const burst = createStarBurst(app.shared);
  world.star.object.add(burst.object);
  // Start with card 1 facing the camera (plan 05).
  const card1 = cards3d.focusTargetOf(1);
  rig.setDefaultYaw(-card1.theta);
  rig.setYaw(-card1.theta);

  const uiRoot = document.getElementById('ui')!;
  const toast = createToast(uiRoot);
  const cards = createCardsFlow({
    content,
    store,
    cards3d,
    controller,
    gestures,
    rig,
    star: world.star,
    burst,
    toast,
    uiRoot,
    reducedMotion,
  });

  // ---- First-visit hint "Kéo để xoay cây" (plan 03/05)
  const hint = store.get().seenHint ? null : createDragHint(uiRoot, () => store.setSeenHint());
  controller.setHandlers({ onFirstDrag: () => hint?.dismiss() });

  const debug = attachDebug({ app, world, rig, gestures, picker, version, reducedMotion });
  if (debug) {
    extendDebug({
      state: () => structuredClone(store.get()),
      reset: () => {
        store.reset();
        cards.syncFromState();
      },
      // TODO(M5): real start screen; until then there is nothing to skip.
      skipStart: () => Promise.resolve(),
      openCard: async (id: number) => {
        await cards.whenIdle();
        if (cards.isOpen()) {
          if (cards.overlay.currentId() === id) return;
          await cards.close();
          await cards.whenIdle();
        }
        await cards.open(id);
      },
      closeOverlay: async () => {
        await cards.whenIdle();
        await cards.close();
      },
      overlayOpen: () => cards.isOpen(),
      starUnlocked: () => world.star.isUnlocked(),
      toast: (msg: string) => toast.show(msg),
    });
  }

  // TODO(M5): the start screen (plan 10) gates the experience here: preload assets with progress,
  // wait for "Chạm để mở" (unlocks audio), then run the intro camera fly-in. Until then we boot
  // straight into the scene.
  app.start();
  cards.start();
  hint?.schedule();
  if (debug) {
    // Ready after the first frame has actually rendered (shaders compiled).
    requestAnimationFrame(() => requestAnimationFrame(() => (debug.ready = true)));
  }
}

boot();
