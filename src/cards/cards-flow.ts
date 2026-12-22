import gsap from 'gsap';
import {
  assetUrl,
  CARD_FLIP_S,
  CARD_FLY_S,
  CARD_FOCUS_DISTANCE,
  CARD_FOCUS_LOOK_BELOW,
  CARD_OVERLAY_AT,
  CARD_OVERLAY_IN_S,
  CARD_REAPPEAR_AT,
  CARD_REAPPEAR_S,
  CARD_RESTORE_S,
  CARD_SWITCH_FLY_S,
  STAR_BLOOM_SCALE,
  STAR_FOCUS,
  STAR_UNLOCK_RETURN_S,
  STAR_Y_OFFSET,
  TOP_FOCUS_DISTANCE,
  TOP_FOCUS_LOOK_BELOW,
} from '@/config';
import { cardById, TOP_CARD_ID } from '@/content';
import type { CameraRig } from '@/interaction/camera-rig';
import type { Controller } from '@/interaction/controller';
import type { Gestures } from '@/interaction/gestures';
import type { StarHandle } from '@/scene/star';
import { TREE_TIP_Y } from '@/scene/tree-shape';
import type { Store } from '@/state/store';
import type { Content } from '@/types';
import type { Toast } from '@/ui/toast';
import { remainingCardsToast, STRINGS } from '@/ui/strings';
import { HANGING_CARD_COUNT } from './card-layout';
import { createCardOverlay, type CardOverlay, type CardOverlayView } from './card-overlay';
import { createProgressChip, type ProgressChip } from './card-progress';
import type { Cards3DHandle } from './cards-3d';
import type { StarBurst } from './star-burst';

export interface CardsFlowDeps {
  content: Content;
  store: Store;
  cards3d: Cards3DHandle;
  controller: Controller;
  gestures: Gestures;
  rig: CameraRig;
  star: StarHandle;
  burst: StarBurst;
  toast: Toast;
  /** #ui layer. */
  uiRoot: HTMLElement;
  reducedMotion: boolean;
  /** Sound hook (plan 08, wired in M5): 'tap-bell' | 'card-open' | 'star-shine' | 'wrong-swipe'. */
  sfx?: (name: CardSfx) => void;
}

export type CardSfx = 'tap-bell' | 'card-open' | 'star-shine' | 'wrong-swipe';

export interface CardsFlow {
  /** Open card 1..9 (tap on card:<id>). Ignored while another card action is running. */
  open(id: number): Promise<void>;
  /** Tap on the star: shake + toast while locked, card 10 once unlocked. */
  tryOpenTop(): Promise<void>;
  close(): Promise<void>;
  navigate(step: 1 | -1): Promise<void>;
  isOpen(): boolean;
  /** Resolves when no card action (fly, overlay, unlock sequence) is running. */
  whenIdle(): Promise<void>;
  /** Call once the scene is visible: replays a pending star unlock (9 read, not yet celebrated). */
  start(): void;
  /** Re-sync 3D + UI after the store was reset (debug). */
  syncFromState(): void;
  readonly overlay: CardOverlay;
  readonly progress: ProgressChip;
}

const delay = (s: number) => new Promise<void>((r) => gsap.delayedCall(s, r));

/**
 * Card choreography (plan 06): camera fly + card flip + overlay, prev/next, progress, and the
 * star / card-10 unlock. Card actions are mutually exclusive (`busy`); user input arriving while
 * busy is dropped, debug calls can `whenIdle()` first.
 */
export function createCardsFlow(deps: CardsFlowDeps): CardsFlow {
  const { content, store, cards3d, controller, rig, star, toast, reducedMotion } = deps;
  const sfx = (name: CardSfx) => deps.sfx?.(name);
  const flyS = (s: number) => (reducedMotion ? Math.min(s, 0.3) : s);
  const starY = TREE_TIP_Y + STAR_Y_OFFSET;

  let busy = false;
  let idleWaiters: Array<() => void> = [];
  let openId: number | null = null;
  let returnCall: gsap.core.Tween | null = null;

  const overlay = createCardOverlay(deps.uiRoot, {
    onRequestClose: () => void flow.close(),
    onRequestNavigate: (step) => void flow.navigate(step),
  });
  const progress = createProgressChip(deps.uiRoot);

  const refreshProgress = () =>
    progress.update(store.viewedCount19(), store.isTopUnlocked(), store.isCardViewed(TOP_CARD_ID));
  store.subscribe(refreshProgress);
  refreshProgress();

  // Any touch cancels the automatic "back to default view" after the unlock.
  deps.gestures.on('interact', () => cancelReturn());

  function cancelReturn() {
    returnCall?.kill();
    returnCall = null;
  }

  async function exclusive(fn: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } finally {
      busy = false;
      const w = idleWaiters;
      idleWaiters = [];
      w.forEach((r) => r());
    }
  }

  const viewOf = (id: number): CardOverlayView => {
    const card = cardById(id, content);
    if (!card) throw new Error(`unknown card ${id}`);
    return {
      card,
      isTop: id === TOP_CARD_ID,
      total: store.isTopUnlocked() ? TOP_CARD_ID : HANGING_CARD_COUNT,
    };
  };

  function markViewed(id: number) {
    store.markCardViewed(id);
    if (id <= HANGING_CARD_COUNT) cards3d.markViewed(id);
  }

  /** Camera framing for a hanging card: rotate it to the front, then close in along its normal. */
  function flyToCard(id: number, duration: number) {
    const ft = cards3d.focusTargetOf(id);
    const rho = Math.hypot(ft.position.x, ft.position.z);
    return rig.flyTo({
      yaw: -ft.theta,
      target: { x: 0, y: ft.position.y - CARD_FOCUS_LOOK_BELOW, z: rho },
      distance: CARD_FOCUS_DISTANCE,
      duration,
    });
  }

  const flyToTop = (duration: number) =>
    rig.flyTo({
      target: { x: 0, y: starY - TOP_FOCUS_LOOK_BELOW, z: 0 },
      distance: TOP_FOCUS_DISTANCE,
      duration,
    });

  function bloomStar(on: boolean) {
    const s = on ? STAR_BLOOM_SCALE : 1;
    gsap.to(star.object.scale, {
      x: s,
      y: s,
      z: s,
      duration: 0.6,
      ease: on ? 'back.out(2)' : 'power2.inOut',
    });
  }

  /** 9 cards read for the first time: look up at the star, light it, celebrate (plan 06). */
  async function unlockSequence() {
    if (!store.unlockTop()) return;
    controller.setOverlayOpen(true); // lock gestures during the flight
    await rig.flyTo({
      target: { x: 0, y: TREE_TIP_Y + STAR_FOCUS.yOffset, z: 0 },
      distance: STAR_FOCUS.distance,
      duration: flyS(STAR_FOCUS.duration),
    });
    void star.setUnlocked(true);
    sfx('star-shine');
    navigator.vibrate?.([30, 40, 30]);
    toast.show(STRINGS.starUnlockedToast);
    controller.setOverlayOpen(false); // the user may now tap the star
    cancelReturn();
    returnCall = gsap.delayedCall(STAR_UNLOCK_RETURN_S, () => {
      returnCall = null;
      if (!busy && !overlay.isOpen() && !rig.isBusy())
        void rig.restoreDefault(flyS(CARD_RESTORE_S));
    });
  }

  const needsUnlock = () => store.viewedCount19() >= HANGING_CARD_COUNT && !store.isTopUnlocked();

  const flow: CardsFlow = {
    overlay,
    progress,
    isOpen: () => overlay.isOpen(),
    whenIdle: () => (busy ? new Promise<void>((r) => idleWaiters.push(r)) : Promise.resolve()),

    open(id) {
      if (id === TOP_CARD_ID) return flow.tryOpenTop();
      if (overlay.isOpen()) return Promise.resolve();
      return exclusive(async () => {
        cancelReturn();
        controller.setOverlayOpen(true);
        sfx('tap-bell');
        openId = id;
        const dur = flyS(CARD_FLY_S);
        const fly = flyToCard(id, dur);
        void cards3d.setOpen(id, true);
        await delay(dur * CARD_OVERLAY_AT);
        sfx('card-open');
        const shown = overlay.open(viewOf(id));
        // The flipped card would sit huge behind the panel (striped back filling the top half):
        // let it dissolve while the panel rises, so the panel + softly blurred tree are the focus.
        cards3d.setHidden(id, true, CARD_OVERLAY_IN_S);
        markViewed(id);
        await Promise.all([fly, shown]);
      });
    },

    tryOpenTop() {
      if (!store.isTopUnlocked()) {
        star.shake();
        sfx('wrong-swipe');
        toast.show(remainingCardsToast(HANGING_CARD_COUNT - store.viewedCount19()));
        return Promise.resolve();
      }
      if (overlay.isOpen()) return Promise.resolve();
      return exclusive(async () => {
        cancelReturn();
        controller.setOverlayOpen(true);
        openId = TOP_CARD_ID;
        sfx('star-shine');
        const dur = flyS(CARD_FLY_S);
        const fly = flyToTop(dur);
        bloomStar(true);
        void deps.burst.play();
        await delay(dur * CARD_OVERLAY_AT);
        const shown = overlay.open(viewOf(TOP_CARD_ID));
        markViewed(TOP_CARD_ID);
        await Promise.all([fly, shown]);
      });
    },

    close() {
      if (!overlay.isOpen()) return Promise.resolve();
      return exclusive(async () => {
        const id = openId;
        await overlay.close();
        openId = null;
        if (id === TOP_CARD_ID) bloomStar(false);
        else if (id !== null) {
          void cards3d.setOpen(id, false);
          // Fade back in once the flip is past edge-on, so the striped back barely shows.
          cards3d.setHidden(id, false, CARD_REAPPEAR_S, CARD_FLIP_S * CARD_REAPPEAR_AT);
        }
        await rig.restoreDefault(flyS(CARD_RESTORE_S));
        controller.setOverlayOpen(false);
        // Celebrate after the reader closes the 9th card, not on top of it.
        if (needsUnlock()) await unlockSequence();
      });
    },

    navigate(step) {
      if (!overlay.isOpen() || openId === null || openId === TOP_CARD_ID) return Promise.resolve();
      return exclusive(async () => {
        const from = openId!;
        const count = store.isTopUnlocked() ? TOP_CARD_ID : HANGING_CARD_COUNT;
        const to = ((from - 1 + step + count) % count) + 1;
        openId = to;
        if (from !== TOP_CARD_ID) {
          void cards3d.setOpen(from, false);
          cards3d.setHidden(from, false, CARD_REAPPEAR_S, CARD_FLIP_S * CARD_REAPPEAR_AT);
        }
        const dur = flyS(CARD_SWITCH_FLY_S);
        let fly: Promise<void>;
        if (to === TOP_CARD_ID) {
          fly = flyToTop(dur);
          bloomStar(true);
          void deps.burst.play();
        } else {
          fly = flyToCard(to, dur);
          void cards3d.setOpen(to, true);
          cards3d.setHidden(to, true, dur * 0.6);
        }
        sfx('card-open');
        const swapped = overlay.swap(viewOf(to));
        markViewed(to);
        await Promise.all([fly, swapped]);
      });
    },

    start() {
      // TODO(M5): plan 10 preloads these behind the loading screen; until then warm the cache here.
      for (const c of content.cards) {
        const img = new Image();
        img.decoding = 'async';
        img.src = assetUrl(c.image);
      }
      if (store.isTopUnlocked()) void star.setUnlocked(true, false);
      else if (needsUnlock()) void exclusive(unlockSequence);
    },

    syncFromState() {
      cancelReturn();
      cards3d.showAll();
      cards3d.applyLayout(store.get().seed);
      cards3d.setViewed(store.get().viewedCards);
      void star.setUnlocked(store.isTopUnlocked(), false);
      star.object.scale.setScalar(1);
      refreshProgress();
    },
  };

  controller.setHandlers({
    onCardTap: (hit) => void flow.open(Number(hit.id)),
    onStarTap: () => void flow.tryOpenTop(),
  });

  return flow;
}
