import './ui/styles/base.css';
import { version } from '../package.json';
import { Controller } from '@/interaction/controller';
import { Fog, Group, Mesh, Vector3 } from 'three';
import { CameraRig } from '@/interaction/camera-rig';
import {
  CAMERA_DEFAULT_DISTANCE,
  CAMERA_DEFAULT_PITCH,
  CAMERA_TARGET,
  FOG_FAR,
  FOG_NEAR,
  INTRO_DISTANCE_FACTOR,
  INTRO_PITCH,
  INTRO_REDUCED_S,
  INTRO_S,
} from '@/config';
import { Gestures } from '@/interaction/gestures';
import { Picker } from '@/interaction/picker';
import { createAppScene, type SceneHandles } from '@/scene/app-scene';
import { buildWorld, type World } from '@/scene/world';
import { isLandmarkId } from '@/scene/landmarks/layout';
import { attachDebug, extendDebug, type XmasDebug } from '@/debug/debug-api';
import { content, validateContent } from '@/content';
import { createCards3D } from '@/cards/cards-3d';
import { createCardsFlow } from '@/cards/cards-flow';
import { createStarBurst } from '@/cards/star-burst';
import { createGiftBoxes } from '@/gifts/gift-boxes';
import { createGiftsFlow } from '@/gifts/tear-flow';
import { getToyMesh } from '@/gifts/reveals';
import { createStore, defaultStorage, handleResetQuery } from '@/state/store';
import { createAudio } from '@/audio/audio';
import { AUDIO_GATE_MS, collectImageUrls, DEFAULT_FONTS, loadImage, preloadAssets } from '@/loader';
import { hasWebGL, showFallback } from '@/ui/fallback';
import { handleContextLoss } from '@/ui/context-lost';
import { createDragHint } from '@/ui/hint';
import { createMusicButton } from '@/ui/music-button';
import { createStartScreen } from '@/ui/start-screen';
import { createToast } from '@/ui/toast';
import type { GiftKind, PerfTier, SwipeDir } from '@/types';

/**
 * Debug URL parameters of the background ring (plan 16 §5.8, needs ?debug=1):
 * `landmark=<id>` isolates it and faces it, `daylight=1` = colour check view,
 * `view=photo&az=&el=&dist=&ty=` = free camera around it (degrees / metres, like the plan's harness).
 */
function applyLandmarkQuery(debug: XmasDebug, app: SceneHandles, world: World): void {
  const q = new URLSearchParams(window.location.search);
  const id = q.get('landmark');
  if (!isLandmarkId(id)) return;
  debug.landmarks.isolate(id, { daylight: q.get('daylight') === '1' });
  void debug.landmarks.faceLandmark(id, { duration: 0 });
  if (q.get('view') !== 'photo') return;
  const num = (key: string, fallback: number) => {
    const v = Number(q.get(key));
    return q.has(key) && Number.isFinite(v) ? v : fallback;
  };
  const az = (num('az', -20) * Math.PI) / 180;
  const el = (num('el', 6) * Math.PI) / 180;
  const dist = num('dist', 11);
  const ty = num('ty', 3);
  const slot = world.landmarks.slotObject(id);
  const eye = new Vector3();
  const look = new Vector3();
  // Registered after the rig's tick: overrides its camera pose every frame.
  app.tick(() => {
    slot.updateWorldMatrix(true, false);
    eye
      .set(
        Math.sin(az) * Math.cos(el) * dist,
        ty + Math.sin(el) * dist,
        Math.cos(az) * Math.cos(el) * dist,
      )
      .applyMatrix4(slot.matrixWorld);
    look.set(0, ty, 0).applyMatrix4(slot.matrixWorld);
    app.camera.position.copy(eye);
    app.camera.lookAt(look);
  });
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
  // iOS may kill a backgrounded tab without a pagehide: hidden is the last reliable moment.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') store.flush();
  });

  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  if (!canvas || !hasWebGL()) {
    showFallback({ cards: content.cards, recipientName: content.recipientName });
    return;
  }

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  // ---- Audio (plan 08) + start screen (plan 10). The start screen takes over the static HTML
  // markup right away so the progress bar is JS-driven while the scene is being built.
  const audio = createAudio(content.music, { muted: store.get().muted });
  const start = createStartScreen({
    recipientName: content.recipientName,
    credit: content.music.credit,
    reducedMotion,
    // Synchronous inside the tap's event handler: the only place iOS lets audio start.
    onTap: () => void audio.unlock(),
  });
  // The jumpscare reveal ducks the music under its own scream (1.5 s scare + tail).
  const sfx: typeof audio.sfx = (name, opts) => {
    if (name === 'jumpscare') audio.duck(1800);
    audio.sfx(name, opts);
  };

  const app = createAppScene(canvas);
  const rig = new CameraRig(app.camera, app.root);
  // Auto-rotate starts with the scene (after the start screen), not behind it.
  rig.setAutoRotate(false);
  app.onResize(() => rig.handleResize());
  // Rig runs first each frame so every object sees the final camera of this frame.
  app.tick((dt) => rig.update(dt));

  const world = buildWorld(app, {
    reducedMotion,
    forcedTier: parseForcedTier(),
    backdrop: content.backdrop,
    recipientName: content.recipientName,
  });
  // Keep the fog band where it was designed relative to the (fitted) default camera distance.
  app.onResize(() => {
    if (!(app.scene.fog instanceof Fog)) return;
    const shift = rig.getDefaultDistance() - CAMERA_DEFAULT_DISTANCE;
    app.scene.fog.near = FOG_NEAR + shift;
    app.scene.fog.far = FOG_FAR + shift;
  });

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
  // Keep ornaments clear of the hanging cards (plan 14); also right when storage is unavailable.
  world.ornaments.excludeCards(cards3d.placements());
  const burst = createStarBurst(app.shared);
  world.star.object.add(burst.object);
  // Start with card 1 facing the camera (plan 05).
  const card1 = cards3d.focusTargetOf(1);
  rig.setDefaultYaw(-card1.theta);
  rig.setYaw(-card1.theta);
  // The LED sign (ring slot 0) sits right behind the tree in that first view (plan 16).
  world.landmarks.setFrontTheta(card1.theta);

  const uiRoot = document.getElementById('ui')!;
  handleContextLoss({
    canvas,
    parent: uiRoot,
    onLost: () => {
      app.stop();
      store.flush();
    },
  });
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
    sfx,
  });

  // ---- Gift boxes (plan 07): ring starts at card 1's angle so one box is front-centre by default.
  const giftBoxes = createGiftBoxes({
    boxes: content.boxes,
    seed: store.get().seed,
    baseTheta: card1.theta,
    reducedMotion,
  });
  app.root.add(giftBoxes.group);
  app.tick((dt, time) => giftBoxes.update(dt, time));
  // The debug flag (`__xmas.flags.reducedMotion`) can force reduced motion for tests.
  let debugFlags: { reducedMotion: boolean } | null = null;
  const gifts = createGiftsFlow({
    content,
    store,
    boxes: giftBoxes,
    controller,
    gestures,
    rig,
    toast,
    uiRoot,
    shared: app.shared,
    camera: app.camera,
    tick: (cb) => app.tick(cb),
    root: app.root,
    reducedMotion: () => debugFlags?.reducedMotion ?? reducedMotion,
    sfx,
  });

  // ---- Music toggle (plan 08): muted state persists in the store.
  createMusicButton(uiRoot, audio, {
    initialMuted: store.get().muted,
    onToggle: (muted) => store.setMuted(muted),
  });

  // ---- First-visit hint "Kéo để xoay cây" (plan 03/05)
  const hint = store.get().seenHint ? null : createDragHint(uiRoot, () => store.setSeenHint());
  controller.setHandlers({ onFirstDrag: () => hint?.dismiss() });

  const debug = attachDebug({ app, world, rig, gestures, picker, version, reducedMotion });
  if (debug) debugFlags = debug.flags;

  // ---- Start screen gate (plan 10)
  let started = false;
  let skipped = false;
  const enterScene = () => {
    if (started) return;
    started = true;
    rig.setAutoRotate(!reducedMotion);
    cards.start();
    hint?.schedule();
  };
  const toDefault = (duration: number) =>
    rig.flyTo({
      target: CAMERA_TARGET,
      distance: rig.getDefaultDistance(),
      pitch: CAMERA_DEFAULT_PITCH,
      duration,
      ease: 'power3.out',
    });

  // Intro start pose (far + as high as the rig allows), hidden by the start screen. A zero-duration
  // tween applies instantly. Re-applied on every resize until the intro runs, because the rig's own
  // resize handler re-fits (and clamps) the distance.
  let introRunning = false;
  app.onResize(() => {
    if (started || skipped || introRunning) return;
    void rig.flyTo({
      distance: rig.getDefaultDistance() * INTRO_DISTANCE_FACTOR,
      pitch: INTRO_PITCH,
      duration: 0,
    });
  });

  // Objects that only join the scene later (gift reveals), compiled up front with the scene so the
  // first gift open doesn't hitch. Kept alive: disposing them would free the cached programs.
  const warmGroup = new Group();
  warmGroup.add(
    getToyMesh().clone(),
    new Mesh(giftBoxes.boxes[0]!.bands[0]!.geometry, giftBoxes.makeFadingMaterial()),
  );

  // Gate the start button on what the first minute needs (plan 10): fonts, card photos, the
  // compiled scene and, for a while, the music. Gift photos are only seen after a 3-swipe tear, so
  // they load after the gate instead of competing for bandwidth with it.
  const loading = preloadAssets({
    images: collectImageUrls({ cards: content.cards, gifts: [] }),
    fonts: DEFAULT_FONTS,
    audio: () => audio.load(),
    // The 1.6 MB BGM must not hold the button on slow links: after this the user can start and the
    // music fades in once it has loaded (Howler queues the play).
    audioTimeoutMs: AUDIO_GATE_MS,
    tasks: [
      () => world.ornaments.buildEnv(),
      // Background ring: waits for its fonts (≤ 3 s), then builds the sign + 5 landmarks, so the
      // warm-up below compiles their programs too.
      () => world.landmarks.ready,
      // Scene programs, then the hidden card/gift extras: separate tasks so a tap can land between.
      () => world.postfx.warmUp(),
      () => world.postfx.warmUp(warmGroup),
      // Only now start rendering (behind the start screen): every program is linked, so the first
      // frames don't block the main thread.
      () => {
        app.start();
        return new Promise<void>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        );
      },
    ],
    onProgress: (p) => start.setProgress(p),
  }).then(() => {
    start.enableStart();
    // ready = scene built + preload done + frames rendered (the start screen may still show).
    if (debug) {
      applyLandmarkQuery(debug, app, world);
      debug.ready = true;
    }
    const later = collectImageUrls({ cards: [], gifts: content.gifts });
    for (const url of later) void loadImage(url).catch(() => undefined);
  });

  void (async () => {
    await Promise.all([loading, start.waitForTap()]);
    if (skipped) return;
    await start.hide();
    if (skipped) return;
    introRunning = true;
    await toDefault(reducedMotion ? INTRO_REDUCED_S : INTRO_S);
    if (!skipped) enterScene();
  })();

  if (debug) {
    extendDebug({
      state: () => structuredClone(store.get()),
      reset: () => {
        store.reset();
        cards.syncFromState();
        // reset() re-seeds the card layout: move the ornament exclusions with it.
        world.ornaments.excludeCards(cards3d.placements());
        giftBoxes.applyLayout(store.get().seed, cards3d.focusTargetOf(1).theta);
        gifts.syncFromState();
        // New seed, new card 1 angle: keep the LED sign behind the tree in the default view.
        world.landmarks.setFrontTheta(cards3d.focusTargetOf(1).theta);
      },
      // ---- Gifts (plan 07 / 11)
      setGiftMap: (map: Record<string, GiftKind>) => {
        if (gifts.isOpen()) throw new Error('setGiftMap: a gift is open');
        if (!store.setGiftMap(map)) throw new Error('setGiftMap: invalid map');
        gifts.syncFromState();
      },
      beginTear: async (boxId: string) => {
        await cards.whenIdle();
        await gifts.whenIdle();
        await gifts.beginTear(boxId);
      },
      showGift: async (boxId: string) => {
        await gifts.whenIdle();
        await gifts.showRevealAgain(boxId);
      },
      tearSwipe: (dir: SwipeDir) => gifts.swipe(dir),
      giftState: () => {
        const s = gifts.state();
        return { phase: s.phase, boxId: s.boxId, step: s.step };
      },
      revealOpen: () => gifts.host.isShown(),
      giftsIdle: () => gifts.whenIdle(),
      // Hide the start screen instantly, skip the intro, keep audio off (never unlock it).
      skipStart: async () => {
        skipped = true;
        start.hideNow();
        await loading;
        await toDefault(0);
        enterScene();
        // The rig applies its pose to the camera in the next frame's tick: wait for a rendered
        // frame so screen positions read right after skipStart() match the default view (with
        // software GL a frame can take seconds, and reads would otherwise see the intro pose).
        await new Promise<void>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        );
      },
      started: () => started,
      audio: () => audio.snapshot(),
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
        if (gifts.isOpen()) {
          await gifts.whenIdle();
          if (gifts.state().phase === 'tearing') await gifts.cancel();
          else await gifts.close();
          await gifts.whenIdle();
          return;
        }
        await cards.whenIdle();
        await cards.close();
      },
      overlayOpen: () => cards.isOpen() || gifts.isOpen(),
      starUnlocked: () => world.star.isUnlocked(),
      // 1 = hanging card shown, 0 = faded out while its overlay is open (QA pass).
      cardVisibility: (id: number) => cards3d.visibilityOf(id),
      toast: (msg: string) => toast.show(msg),
    });
  }
}

// Let the browser paint the static start screen (index.html) before the heavy scene setup runs;
// otherwise a warm cache executes the bundle before the first paint and the screen stays blank.
let booted = false;
const bootOnce = () => {
  if (booted) return;
  booted = true;
  boot();
};
requestAnimationFrame(() => setTimeout(bootOnce, 0));
// rAF doesn't fire in a background tab; don't wait for the tab to become visible.
setTimeout(bootOnce, 250);
