import gsap from 'gsap';
import { Group, type Object3D, type PerspectiveCamera } from 'three';
import {
  BOX_INNER_GLOW_SIZE,
  BOX_SIZE,
  GIFT_BIG_CONFETTI,
  GIFT_CONFETTI,
  GIFT_FOCUS,
  GIFT_FOCUS_S,
  GIFT_LID_OPEN_S,
  GIFT_POINT_LIGHT,
  GIFT_RESTORE_S,
  GIFT_REVEAL_DELAY_S,
  GIFT_REVEAL_VIEW,
  GIFT_TAP_HINT_DELAY_MS,
  GIFT_WRAP_FLY,
  GIFT_WRONG_SHAKE,
  BOX_LID_OPEN_ANGLE,
  TREE_HEIGHT,
} from '@/config';
import type { CameraRig, FlyToOptions } from '@/interaction/camera-rig';
import type { Controller } from '@/interaction/controller';
import type { Gestures } from '@/interaction/gestures';
import type { SharedUniforms } from '@/scene/app-scene';
import type { Store } from '@/state/store';
import type { Content, GiftContent, GiftKind, SwipeDir } from '@/types';
import type { Toast } from '@/ui/toast';
import { remainingGiftsToast, STRINGS } from '@/ui/strings';
import { createConfetti3D } from './confetti-3d';
import { LID_TOP, type GiftBox, type GiftBoxesHandle } from './gift-boxes';
import { createRevealHost, type RevealHost } from './reveal-host';
import { REVEALS, type GiftReveal, type GiftSfx } from './reveals';
import { createTearHint, type TearHint } from './tear-hint';
import {
  initialTearState,
  tearReducer,
  type TearEffect,
  type TearEvent,
  type TearState,
} from './tear-machine';

export interface GiftsFlowDeps {
  content: Content;
  store: Store;
  boxes: GiftBoxesHandle;
  controller: Controller;
  gestures: Gestures;
  rig: CameraRig;
  toast: Toast;
  /** #ui layer. */
  uiRoot: HTMLElement;
  shared: SharedUniforms;
  /** Scene camera (handed to reveals that place 3D objects on screen). */
  camera: PerspectiveCamera;
  /** app.tick (per-frame callbacks for reveal 3D objects). */
  tick(cb: (dt: number, time: number) => void): () => void;
  /** World root (hosts the big "all gifts opened" confetti). */
  root: Object3D;
  /** prefers-reduced-motion, or the debug flag. Read at use time. */
  reducedMotion: () => boolean;
  /** Sound hook (plan 08, wired in M5). `variant` = paper-tear pitch 0..2. */
  sfx?: (name: GiftSfx, variant?: number) => void;
}

export interface GiftsFlow {
  /** Double-tap on a box: start tearing (ignored for opened boxes / while busy). Resolves once the hint shows. */
  beginTear(id: string): Promise<void>;
  /** Tap on an opened box: show its gift again (no tearing). */
  showRevealAgain(id: string): Promise<void>;
  /** Feed a swipe (controller routes swipes here in 'tear' mode). */
  swipe(dir: SwipeDir): Promise<void>;
  cancel(): Promise<void>;
  /** Close the reveal panel (✕). */
  close(): Promise<void>;
  /** Anything gift-related on screen (not idle). */
  isOpen(): boolean;
  state(): Readonly<TearState>;
  /** Resolves when no gift animation is running. */
  whenIdle(): Promise<void>;
  /** Re-sync box visuals after giftMap / openedBoxes changed (debug setGiftMap / reset). */
  syncFromState(): void;
  readonly host: RevealHost;
  readonly hint: TearHint;
}

const delay = (s: number) => new Promise<void>((r) => gsap.delayedCall(s, r));

const DIR_VEC: Record<SwipeDir, { x: number; y: number }> = {
  up: { x: 0, y: 1 },
  down: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported (iOS Safari) */
  }
}

/**
 * Gift choreography (plan 07): focus → 3 guided swipes tear the paper → lid pops → reveal panel →
 * close. The pure state machine lives in tear-machine.ts; this module performs its effects.
 */
export function createGiftsFlow(deps: GiftsFlowDeps): GiftsFlow {
  const { content, store, boxes, controller, gestures, rig, toast } = deps;
  const sfx = (name: GiftSfx, variant?: number) => deps.sfx?.(name, variant);
  const flyS = (s: number) => (deps.reducedMotion() ? Math.min(s, 0.3) : s);

  let ms: TearState = initialTearState;
  let pending = 0;
  let idleWaiters: Array<() => void> = [];
  let reveal: GiftReveal | null = null;
  let anchor: Group | null = null;
  let freshOpen = false;
  let tapHintTimer: ReturnType<typeof setTimeout> | null = null;

  const host = createRevealHost(deps.uiRoot, () => void flow.close());
  const hint = createTearHint(deps.uiRoot, () => void flow.cancel());

  const confetti = createConfetti3D(deps.shared, GIFT_CONFETTI);
  const bigConfetti = createConfetti3D(deps.shared, {
    ...GIFT_BIG_CONFETTI,
    size: 0.09,
    spread: 1,
    seed: 977,
  });
  bigConfetti.object.position.set(0, TREE_HEIGHT * 0.55, 0);
  deps.root.add(bigConfetti.object);
  boxes.group.add(confetti.object);

  const kindOf = (id: string): GiftKind | null => store.get().giftMap[id] ?? null;
  const giftOf = (kind: GiftKind): GiftContent | undefined =>
    content.gifts.find((g) => g.kind === kind);
  const current = (): GiftBox | undefined => (ms.boxId ? boxes.get(ms.boxId) : undefined);

  function track<T>(p: Promise<T>): Promise<T> {
    pending++;
    const done = () => {
      pending--;
      if (pending === 0) {
        const w = idleWaiters;
        idleWaiters = [];
        w.forEach((r) => r());
      }
    };
    p.then(done, done);
    return p;
  }

  function dispatch(ev: TearEvent): Promise<void> {
    const r = tearReducer(ms, ev);
    ms = r.state;
    if (!r.effects.length) return Promise.resolve();
    return track(runEffects(r.effects));
  }

  async function runEffects(effects: TearEffect[]) {
    for (const e of effects) {
      switch (e.type) {
        case 'focus':
          await focus(e.boxId, e.again);
          break;
        case 'hint':
          if (e.step === 0) gestures.setMode('tear');
          hint.show(e.step, e.dir);
          break;
        case 'tear':
          tearBand(e.step, e.dir);
          break;
        case 'wrong':
          wrongSwipe();
          break;
        case 'open':
          await openLid();
          break;
        case 'reveal':
          await showReveal(e.again);
          break;
        case 'cancel':
          await restore(false);
          break;
        case 'close':
          await closeReveal();
          break;
        case 'idle':
          afterClose();
          break;
      }
    }
  }

  // ---- Camera framings
  function focusView(b: GiftBox, duration: number): FlyToOptions {
    return {
      yaw: -b.placement.theta,
      target: {
        x: 0,
        y: GIFT_FOCUS.lift + GIFT_FOCUS.lookUp,
        z: Math.hypot(b.placement.x, b.placement.z),
      },
      distance: GIFT_FOCUS.distance,
      pitch: GIFT_FOCUS.pitch,
      duration,
    };
  }
  function revealView(b: GiftBox, duration: number): FlyToOptions {
    return {
      ...focusView(b, duration),
      target: {
        x: 0,
        y: GIFT_FOCUS.lift + GIFT_FOCUS.lookUp - GIFT_REVEAL_VIEW.lookBelow,
        z: Math.hypot(b.placement.x, b.placement.z),
      },
      distance: GIFT_REVEAL_VIEW.distance,
    };
  }

  function cancelTapHint() {
    if (tapHintTimer !== null) clearTimeout(tapHintTimer);
    tapHintTimer = null;
  }

  // ---- Effects
  async function focus(id: string, again: boolean) {
    cancelTapHint();
    const b = boxes.get(id);
    if (!b) return;
    controller.setOverlayOpen(true);
    document.body.classList.add('is-gift-focus');
    sfx('tap-bell');
    boxes.setArticulated(id, true);
    hint.setBackdrop(true, 0.5);
    const dur = flyS(GIFT_FOCUS_S);
    gsap.killTweensOf([b.lift.position, b.lift.scale, b.group.rotation, b.bob.rotation]);
    b.bob.rotation.set(0, 0, 0);
    const sc = GIFT_FOCUS.scale;
    gsap.to(b.lift.position, { y: GIFT_FOCUS.lift, duration: dur, ease: 'power3.out' });
    gsap.to(b.lift.scale, { x: sc, y: sc, z: sc, duration: dur, ease: 'back.out(1.4)' });
    gsap.to(b.group.rotation, { y: boxes.facingRotation(b), duration: dur, ease: 'power2.out' });
    if (again) b.icon.visible = false;
    void boxes.fadeOthers(id, dur * 0.6);
    await rig.flyTo(again ? revealView(b, dur) : focusView(b, dur));
    await dispatch({ type: 'focused' });
  }

  function tearBand(step: number, dir: SwipeDir) {
    const b = current();
    const band = b?.bands[step];
    if (!b || !band) return;
    sfx('paper-tear', step);
    vibrate(20);
    const mat = boxes.makeFadingMaterial();
    band.material = mat;
    const v = DIR_VEC[dir];
    const d = GIFT_WRAP_FLY.distance;
    const dur = GIFT_WRAP_FLY.duration;
    const p = band.position;
    const rise = p.y + v.y * d * 0.75 + 0.1;
    const rnd = () => (Math.random() - 0.5) * 2;
    const tl = gsap.timeline({ onComplete: () => void (band.visible = false) });
    tl.to(p, { x: v.x * d, z: 0.3, duration: dur, ease: 'power2.out' }, 0)
      .to(p, { y: rise, duration: dur * 0.45, ease: 'power2.out' }, 0)
      .to(p, { y: rise - GIFT_WRAP_FLY.drop, duration: dur * 0.55, ease: 'power2.in' }, dur * 0.45)
      .to(
        band.rotation,
        {
          x: rnd() * 0.9 + (v.y ? -v.y * 0.8 : 0),
          y: rnd() * 0.8,
          z: -v.x * (0.7 + Math.random() * 0.6),
          duration: dur,
          ease: 'power1.out',
        },
        0,
      )
      .to(band.scale, { x: 0.9, y: 0.9, z: 0.9, duration: dur }, 0)
      .to(mat, { opacity: 0, duration: dur * 0.6, ease: 'power1.in' }, dur * 0.4);
  }

  function wrongSwipe() {
    const b = current();
    sfx('wrong-swipe');
    hint.flashWrong();
    toast.show(STRINGS.tearWrong);
    if (!b) return;
    const a = GIFT_WRONG_SHAKE.angle;
    gsap.killTweensOf(b.bob.rotation);
    gsap.fromTo(
      b.bob.rotation,
      { z: 0 },
      {
        keyframes: { z: [0, a, -a, a * 0.6, -a * 0.6, 0] },
        duration: GIFT_WRONG_SHAKE.duration,
        ease: 'none',
      },
    );
  }

  async function openLid() {
    const b = current();
    if (!b) return;
    controller.setOverlayOpen(true); // lock gestures again while the lid pops
    hint.hide();
    await delay(0.25); // let the last paper band clear the box
    // Persist at the moment the lid opens (plan 07): a reload from here on never tears again.
    freshOpen = !store.isBoxOpened(b.id);
    store.markBoxOpened(b.id);
    store.flush(); // write now, not after the debounce: "lid opened ⇒ box opened" survives a reload
    b.opened = true;
    b.kind = kindOf(b.id);

    gsap.to(b.lidPivot.rotation, {
      x: -BOX_LID_OPEN_ANGLE,
      duration: GIFT_LID_OPEN_S,
      ease: 'back.out(1.4)',
    });
    gsap.to(b.bow.position, { y: LID_TOP + 0.4, duration: 0.45, ease: 'power2.out' });
    gsap.to(b.bow.rotation, { y: Math.PI * 1.5, duration: 0.55, ease: 'power1.out' });
    gsap.to(b.bow.scale, {
      x: 0.001,
      y: 0.001,
      z: 0.001,
      duration: 0.3,
      delay: 0.25,
      ease: 'back.in(2)',
      onComplete: () => void (b.bow.visible = false),
    });

    const light = boxes.light;
    b.lift.add(light);
    light.position.set(0, BOX_SIZE.h + 0.25, 0.12);
    gsap.killTweensOf(light);
    gsap
      .timeline()
      .to(light, { intensity: GIFT_POINT_LIGHT.peak, duration: 0.25, ease: 'power2.out' })
      .to(light, { intensity: GIFT_POINT_LIGHT.rest, duration: 0.9, ease: 'power2.inOut' });

    const glow = b.innerGlow;
    glow.visible = true;
    gsap.killTweensOf(glow.scale);
    gsap
      .timeline()
      .fromTo(
        glow.scale,
        { x: 0.001, y: 0.001, z: 0.001 },
        {
          x: BOX_INNER_GLOW_SIZE * 3,
          y: BOX_INNER_GLOW_SIZE * 3,
          z: BOX_INNER_GLOW_SIZE * 3,
          duration: 0.35,
          ease: 'power2.out',
        },
      )
      .to(glow.scale, {
        x: BOX_INNER_GLOW_SIZE,
        y: BOX_INNER_GLOW_SIZE,
        z: BOX_INNER_GLOW_SIZE,
        duration: 0.8,
        ease: 'power2.inOut',
      });

    b.lift.add(confetti.object);
    confetti.object.position.set(0, BOX_SIZE.h, 0);
    void confetti.play();
    sfx('gift-pop');
    vibrate([40, 30, 60]);
    await delay(GIFT_REVEAL_DELAY_S);
    await dispatch({ type: 'lidOpened' });
  }

  async function showReveal(again: boolean) {
    const b = current();
    if (!b) return;
    const kind = b.kind ?? kindOf(b.id);
    const gift = kind ? giftOf(kind) : undefined;
    if (!kind || !gift) return;
    b.icon.visible = false;
    if (!again) void rig.flyTo(revealView(b, flyS(GIFT_REVEAL_VIEW.duration)));
    anchor = new Group();
    anchor.name = 'reveal-anchor';
    anchor.position.y = LID_TOP;
    b.lift.add(anchor);
    const a = anchor;
    reveal = REVEALS[kind]();
    await host.open(reveal, gift, {
      scene3d: { anchor: a, shared: deps.shared, camera: deps.camera, onFrame: deps.tick },
      sfx,
      vibrate,
      reducedMotion: deps.reducedMotion(),
      replay: again,
      delay,
    });
  }

  async function closeReveal() {
    await host.close();
    reveal = null;
    anchor?.removeFromParent();
    anchor = null;
    await restore(true);
    await dispatch({ type: 'closed' });
  }

  /** Put the focused box back on the ring and return to the default view. */
  async function restore(opened: boolean) {
    const b = current();
    hint.hide();
    hint.setBackdrop(false, 0.4);
    document.body.classList.remove('is-gift-focus');
    const light = boxes.light;
    gsap.killTweensOf(light);
    gsap.to(light, {
      intensity: 0,
      duration: 0.4,
      onComplete: () => void boxes.group.add(light),
    });
    if (!b) {
      controller.setOverlayOpen(false);
      return;
    }
    const dur = flyS(GIFT_RESTORE_S);
    gsap.killTweensOf([b.lift.position, b.lift.scale, b.group.rotation, b.bob.rotation]);
    b.bob.rotation.set(0, 0, 0);
    gsap.to(b.lift.position, { y: 0, duration: dur, ease: 'power2.inOut' });
    gsap.to(b.lift.scale, { x: 1, y: 1, z: 1, duration: dur, ease: 'power2.inOut' });
    gsap.to(b.group.rotation, {
      y: b.placement.theta + b.placement.spin,
      duration: dur,
      ease: 'power2.inOut',
    });
    if (opened) boxes.setOpened(b.id, b.kind ?? kindOf(b.id), true);
    else boxes.setOpened(b.id, null, false);
    void boxes.fadeOthers(null, dur * 0.8);
    await rig.restoreDefault(dur);
    boxes.setArticulated(b.id, false);
    controller.setOverlayOpen(false);
  }

  function afterClose() {
    const remaining = content.boxes.filter((bx) => !store.isBoxOpened(bx.id)).length;
    if (remaining > 0) toast.show(remainingGiftsToast(remaining));
    else if (freshOpen) {
      toast.show(STRINGS.allGiftsOpened, { durationMs: 4000 });
      void bigConfetti.play();
      sfx('gift-pop');
      vibrate([30, 40, 30, 40, 60]);
    }
    freshOpen = false;
  }

  const flow: GiftsFlow = {
    host,
    hint,
    beginTear(id) {
      const box = content.boxes.find((b) => b.id === id);
      if (!box) return Promise.resolve();
      return dispatch({
        type: 'begin',
        boxId: id,
        sequence: box.tearSequence,
        opened: store.isBoxOpened(id),
      });
    },
    showRevealAgain(id) {
      return dispatch({ type: 'show', boxId: id, opened: store.isBoxOpened(id) });
    },
    swipe: (dir) => dispatch({ type: 'swipe', dir }),
    cancel: () => dispatch({ type: 'cancel' }),
    close: () => dispatch({ type: 'close' }),
    isOpen: () => ms.phase !== 'idle',
    state: () => ms,
    whenIdle: () =>
      pending === 0 ? Promise.resolve() : new Promise<void>((r) => idleWaiters.push(r)),
    syncFromState() {
      if (ms.phase !== 'idle') return;
      const s = store.get();
      for (const bx of content.boxes) {
        const opened = s.openedBoxes.includes(bx.id);
        boxes.setOpened(bx.id, s.giftMap[bx.id] ?? null, opened);
      }
    },
  };

  controller.setHandlers({
    onBoxDoubleTap: (hit) => {
      cancelTapHint();
      void flow.beginTear(String(hit.id));
    },
    onBoxTap: (hit) => {
      if (ms.phase !== 'idle') return;
      const id = String(hit.id);
      if (store.isBoxOpened(id)) {
        void flow.showRevealAgain(id);
        return;
      }
      // First tap of a possible double tap: a little hop now, the hint only if no second tap follows.
      const b = boxes.get(id);
      if (b && !deps.reducedMotion()) {
        gsap.killTweensOf(b.bob.rotation);
        gsap.fromTo(
          b.bob.rotation,
          { z: 0 },
          { keyframes: { z: [0, 0.06, -0.05, 0.02, 0] }, duration: 0.4, ease: 'none' },
        );
      }
      cancelTapHint();
      tapHintTimer = setTimeout(() => {
        tapHintTimer = null;
        if (ms.phase === 'idle') toast.show(STRINGS.boxDoubleTapHint);
      }, GIFT_TAP_HINT_DELAY_MS);
    },
    onSwipe: (e) => void flow.swipe(e.dir),
  });

  flow.syncFromState();
  return flow;
}
