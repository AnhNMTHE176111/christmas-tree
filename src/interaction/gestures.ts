import {
  DOUBLE_TAP_MAX_DIST_PX,
  DOUBLE_TAP_MAX_MS,
  DRAG_THRESHOLD_PX,
  SWIPE_MAX_ANGLE_DEG,
  SWIPE_MAX_MS,
  SWIPE_MIN_PX,
  TAP_MAX_MOVE_PX,
  TAP_MAX_MS,
  WHEEL_ZOOM_PER_PX,
} from '@/config';
import type { SwipeDir } from '@/types';

export type GestureMode = 'orbit' | 'tear' | 'locked';

export interface Point2 {
  x: number;
  y: number;
}

export interface GestureEventMap {
  /** Incremental movement in CSS px since the previous drag event (1 finger, after 6 px). */
  drag: { dx: number; dy: number };
  /** Release velocity in CSS px/s (for inertia). */
  dragend: { vx: number; vy: number };
  /** Relative scale vs. previous event (>1 = fingers apart = zoom in). Also emitted by mouse wheel. */
  pinch: { scale: number; center: Point2 };
  /** Coordinates are CSS px relative to the canvas' top-left corner. */
  tap: Point2;
  doubletap: Point2;
  swipe: { dir: SwipeDir; distance: number; duration: number };
  /** Any pointer down (used by the rig to stop auto-rotate / inertia). */
  interact: Record<string, never>;
}

export type GestureName = keyof GestureEventMap;
type Listener<K extends GestureName> = (e: GestureEventMap[K]) => void;

/**
 * Pure swipe classifier (plan 05). Screen coordinates (y grows downward).
 * Returns null if too short, too slow, or more than SWIPE_MAX_ANGLE_DEG off the main axis.
 */
export function classifySwipe(start: Point2, end: Point2, durationMs: number): SwipeDir | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dist = Math.hypot(dx, dy);
  if (dist < SWIPE_MIN_PX || durationMs > SWIPE_MAX_MS || durationMs < 0) return null;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const offAxisDeg = (Math.atan2(Math.min(ax, ay), Math.max(ax, ay)) * 180) / Math.PI;
  // Strictly less than the limit; also rejects the 45° diagonal ambiguity.
  if (offAxisDeg > SWIPE_MAX_ANGLE_DEG || ax === ay) return null;
  if (ax > ay) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

interface TrackedPointer {
  id: number;
  startX: number;
  startY: number;
  startT: number;
  x: number;
  y: number;
  /** Set when this pointer took part in a pinch or exceeded tap limits. */
  tapEligible: boolean;
}

/**
 * Pointer Events gesture recognizer bound to one element (the canvas, `touch-action: none`).
 * Also maps desktop input: mouse drag = 1-finger drag, wheel = pinch.
 */
export class Gestures {
  private mode: GestureMode = 'orbit';
  private readonly listeners: { [K in GestureName]?: Array<Listener<K>> } = {};
  private readonly pointers = new Map<number, TrackedPointer>();
  private dragging = false;
  private lastMoveX = 0;
  private lastMoveY = 0;
  private lastMoveT = 0;
  private velX = 0;
  private velY = 0;
  private pinchDist = 0;
  private lastTapT = -Infinity;
  private lastTapX = 0;
  private lastTapY = 0;
  private readonly center: Point2 = { x: 0, y: 0 };
  private readonly abort = new AbortController();

  constructor(private readonly el: HTMLElement) {
    const opts = { signal: this.abort.signal };
    el.addEventListener('pointerdown', this.onDown, opts);
    el.addEventListener('pointermove', this.onMove, opts);
    el.addEventListener('pointerup', this.onUp, opts);
    el.addEventListener('pointercancel', this.onCancel, opts);
    el.addEventListener('lostpointercapture', this.onCancel, opts);
    el.addEventListener('wheel', this.onWheel, { signal: this.abort.signal, passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault(), opts);
  }

  setMode(mode: GestureMode): void {
    this.mode = mode;
    if (mode === 'locked') this.reset();
  }

  getMode(): GestureMode {
    return this.mode;
  }

  on<K extends GestureName>(name: K, fn: Listener<K>): () => void {
    const list = (this.listeners[name] ??= []) as Array<Listener<K>>;
    list.push(fn);
    return () => {
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    };
  }

  /** Inject a synthetic event (debug API / tests). Respects the current mode. */
  emit<K extends GestureName>(name: K, e: GestureEventMap[K]): void {
    if (this.mode === 'locked') return;
    const list = this.listeners[name] as Array<Listener<K>> | undefined;
    if (!list) return;
    for (let i = 0; i < list.length; i++) list[i]!(e);
  }

  dispose(): void {
    this.abort.abort();
    this.pointers.clear();
  }

  private reset() {
    this.pointers.clear();
    this.dragging = false;
    this.pinchDist = 0;
  }

  private local(e: PointerEvent | WheelEvent): Point2 {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.mode === 'locked') return;
    e.preventDefault();
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events may not be capturable */
    }
    const p = this.local(e);
    const now = e.timeStamp || performance.now();
    this.pointers.set(e.pointerId, {
      id: e.pointerId,
      startX: p.x,
      startY: p.y,
      startT: now,
      x: p.x,
      y: p.y,
      tapEligible: this.pointers.size === 0,
    });
    this.emit('interact', {});
    if (this.pointers.size === 2) {
      // Second finger: start pinch, cancel any drag/tap of the first one.
      for (const tp of this.pointers.values()) tp.tapEligible = false;
      this.endDrag(false);
      this.pinchDist = this.currentPinchDistance();
    } else if (this.pointers.size === 1) {
      this.lastMoveX = p.x;
      this.lastMoveY = p.y;
      this.lastMoveT = now;
      this.velX = 0;
      this.velY = 0;
    }
  };

  private onMove = (e: PointerEvent) => {
    const tp = this.pointers.get(e.pointerId);
    if (!tp || this.mode === 'locked') return;
    const p = this.local(e);
    tp.x = p.x;
    tp.y = p.y;
    const now = e.timeStamp || performance.now();

    if (this.pointers.size >= 2) {
      if (this.mode !== 'orbit') return;
      const d = this.currentPinchDistance();
      if (this.pinchDist > 0 && d > 0) {
        this.pinchCenter();
        this.emit('pinch', {
          scale: d / this.pinchDist,
          center: { x: this.center.x, y: this.center.y },
        });
      }
      this.pinchDist = d;
      return;
    }

    const moved = Math.hypot(p.x - tp.startX, p.y - tp.startY);
    if (moved > TAP_MAX_MOVE_PX) tp.tapEligible = false;
    if (!this.dragging && moved > DRAG_THRESHOLD_PX) {
      this.dragging = true;
      // Start incremental deltas from the current position so there is no jump.
      this.lastMoveX = p.x;
      this.lastMoveY = p.y;
      this.lastMoveT = now;
      return;
    }
    if (!this.dragging) return;
    const dx = p.x - this.lastMoveX;
    const dy = p.y - this.lastMoveY;
    const dt = Math.max(1, now - this.lastMoveT);
    // Exponential smoothing of release velocity (px/s).
    this.velX = this.velX * 0.6 + (dx / dt) * 1000 * 0.4;
    this.velY = this.velY * 0.6 + (dy / dt) * 1000 * 0.4;
    this.lastMoveX = p.x;
    this.lastMoveY = p.y;
    this.lastMoveT = now;
    if (this.mode === 'orbit' && (dx !== 0 || dy !== 0)) this.emit('drag', { dx, dy });
  };

  private onUp = (e: PointerEvent) => {
    const tp = this.pointers.get(e.pointerId);
    if (!tp) return;
    this.pointers.delete(e.pointerId);
    if (this.mode === 'locked') return;
    const p = this.local(e);
    const now = e.timeStamp || performance.now();

    if (this.pointers.size === 1) {
      // Pinch → one finger left: rebase it so drag continues without a jump, never a tap.
      const rest = this.pointers.values().next().value as TrackedPointer;
      rest.tapEligible = false;
      rest.startX = rest.x;
      rest.startY = rest.y;
      rest.startT = now;
      this.lastMoveX = rest.x;
      this.lastMoveY = rest.y;
      this.lastMoveT = now;
      this.velX = 0;
      this.velY = 0;
      this.dragging = false;
      this.pinchDist = 0;
      return;
    }
    if (this.pointers.size > 1) return;

    const duration = now - tp.startT;
    // Stale velocity (finger held still before release) should not fling.
    if (now - this.lastMoveT > 80) {
      this.velX = 0;
      this.velY = 0;
    }
    this.endDrag(true);

    const swipe = classifySwipe({ x: tp.startX, y: tp.startY }, p, duration);
    if (swipe && (this.mode === 'tear' || this.mode === 'orbit')) {
      this.emit('swipe', {
        dir: swipe,
        distance: Math.hypot(p.x - tp.startX, p.y - tp.startY),
        duration,
      });
    }

    const moved = Math.hypot(p.x - tp.startX, p.y - tp.startY);
    if (tp.tapEligible && duration < TAP_MAX_MS && moved < TAP_MAX_MOVE_PX) {
      const isDouble =
        now - this.lastTapT < DOUBLE_TAP_MAX_MS &&
        Math.hypot(p.x - this.lastTapX, p.y - this.lastTapY) < DOUBLE_TAP_MAX_DIST_PX;
      if (isDouble) {
        this.lastTapT = -Infinity;
        if (this.mode === 'orbit') this.emit('doubletap', { x: p.x, y: p.y });
        // In 'tear' mode a double tap is just a second tap.
        else this.emit('tap', { x: p.x, y: p.y });
      } else {
        this.lastTapT = now;
        this.lastTapX = p.x;
        this.lastTapY = p.y;
        this.emit('tap', { x: p.x, y: p.y });
      }
    }
  };

  private onCancel = (e: PointerEvent) => {
    // Treat like pointerup without tap/swipe (Safari steals gestures with pointercancel).
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) this.endDrag(false);
    else this.pinchDist = 0;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (this.mode !== 'orbit') return;
    const p = this.local(e);
    const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    this.emit('interact', {});
    this.emit('pinch', { scale: Math.exp(-px * WHEEL_ZOOM_PER_PX), center: p });
  };

  private endDrag(withVelocity: boolean) {
    if (this.dragging && this.mode === 'orbit') {
      this.emit('dragend', withVelocity ? { vx: this.velX, vy: this.velY } : { vx: 0, vy: 0 });
    }
    this.dragging = false;
  }

  private currentPinchDistance(): number {
    const it = this.pointers.values();
    const a = it.next().value as TrackedPointer | undefined;
    const b = it.next().value as TrackedPointer | undefined;
    if (!a || !b) return 0;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private pinchCenter() {
    const it = this.pointers.values();
    const a = it.next().value as TrackedPointer;
    const b = it.next().value as TrackedPointer;
    this.center.x = (a.x + b.x) / 2;
    this.center.y = (a.y + b.y) / 2;
  }
}
