import { PITCH_PER_PX, YAW_PER_PX } from '@/config';
import type { StarHandle } from '@/scene/star';
import type { CameraRig } from './camera-rig';
import type { GestureEventMap, Gestures } from './gestures';
import type { Picker, PickResult } from './picker';

/**
 * Hooks later milestones plug in (plan 05 "Điều phối"):
 *  - M3 cards: onCardTap → cards.open(id); onStarTap → cards.tryOpenTop()
 *  - M4 gifts: onBoxTap → gifts.showRevealAgain(id) if opened; onBoxDoubleTap → gifts.beginTear(id)
 *  - M4 tear flow: onSwipe while in 'tear' mode
 */
export interface ControllerHandlers {
  onCardTap?(hit: PickResult): void;
  onStarTap?(hit: PickResult): void;
  onBoxTap?(hit: PickResult): void;
  onBoxDoubleTap?(hit: PickResult): void;
  onSwipe?(e: GestureEventMap['swipe']): void;
  /** First drag of the session (plan 05 hint). */
  onFirstDrag?(): void;
}

export interface ControllerDeps {
  gestures: Gestures;
  rig: CameraRig;
  picker: Picker;
  star: StarHandle;
  /** prefers-reduced-motion: auto-rotate stays off (plan 03). */
  reducedMotion?: boolean;
}

export class Controller {
  private handlers: ControllerHandlers = {};
  private dragged = false;

  constructor(private readonly deps: ControllerDeps) {
    const { gestures, rig } = deps;

    gestures.on('interact', () => rig.notifyInteraction());

    gestures.on('drag', ({ dx, dy }) => {
      if (rig.isBusy()) return;
      rig.rotateBy(dx * YAW_PER_PX);
      rig.setPitch(rig.pitch + dy * PITCH_PER_PX);
      if (!this.dragged) {
        this.dragged = true;
        this.handlers.onFirstDrag?.();
      }
    });

    gestures.on('dragend', ({ vx }) => {
      if (rig.isBusy()) return;
      rig.fling(vx * YAW_PER_PX);
    });

    gestures.on('pinch', ({ scale }) => {
      if (rig.isBusy()) return;
      rig.zoomBy(scale);
    });

    gestures.on('tap', ({ x, y }) => {
      if (rig.isBusy() || gestures.getMode() !== 'orbit') return;
      const hit = deps.picker.pickAt(x, y);
      if (!hit) return; // tapping empty space does nothing (plan 05)
      if (hit.type === 'card') this.handlers.onCardTap?.(hit);
      else if (hit.type === 'star') {
        if (this.handlers.onStarTap) this.handlers.onStarTap(hit);
        else if (!deps.star.isUnlocked()) deps.star.shake();
      } else if (hit.type === 'box') this.handlers.onBoxTap?.(hit);
    });

    gestures.on('doubletap', ({ x, y }) => {
      if (rig.isBusy() || gestures.getMode() !== 'orbit') return;
      const hit = deps.picker.pickAt(x, y);
      if (hit?.type === 'box') this.handlers.onBoxDoubleTap?.(hit);
    });

    gestures.on('swipe', (e) => {
      if (gestures.getMode() === 'tear') this.handlers.onSwipe?.(e);
    });
  }

  setHandlers(h: ControllerHandlers): void {
    this.handlers = { ...this.handlers, ...h };
  }

  /** Overlay open → 'locked'; closed → 'orbit' (plan 05). */
  setOverlayOpen(open: boolean): void {
    this.deps.gestures.setMode(open ? 'locked' : 'orbit');
    this.deps.rig.setAutoRotate(!open && !this.deps.reducedMotion);
  }
}
