import gsap from 'gsap';
import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import {
  AUTO_ROTATE_EASE_S,
  AUTO_ROTATE_IDLE_S,
  AUTO_ROTATE_SPEED,
  CAMERA_DEFAULT_DISTANCE,
  CAMERA_DEFAULT_PITCH,
  CAMERA_MIN_HEIGHT,
  CAMERA_FIT_DEPTH,
  CAMERA_FIT_HALF_WIDTH,
  CAMERA_FIT_WIDTH,
  CAMERA_FLY_S,
  CAMERA_TARGET,
  DISTANCE_MAX,
  DISTANCE_MIN,
  PITCH_MAX,
  PITCH_MIN,
  TREE_RADIUS,
  YAW_DAMPING,
} from '@/config';

export interface FlyToOptions {
  target?: { x: number; y: number; z: number };
  distance?: number;
  pitch?: number;
  /** Absolute yaw (root rotation.y). Travels the shortest way around. */
  yaw?: number;
  /** Seconds. Defaults to CAMERA_FLY_S. */
  duration?: number;
  ease?: string;
}

export interface RigState {
  yaw: number;
  pitch: number;
  distance: number;
  target: { x: number; y: number; z: number };
}

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Shortest signed angular difference to - from, in (-π, π]. */
export function shortestAngle(from: number, to: number): number {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

/**
 * Camera rig (plan 05). Yaw rotates the world `root` around Y (the camera never orbits); pitch and
 * distance place the camera on a vertical arc around `target`.
 */
export class CameraRig {
  yaw = 0;
  yawVelocity = 0;
  pitch = CAMERA_DEFAULT_PITCH;
  distance = CAMERA_DEFAULT_DISTANCE;
  readonly target = new Vector3(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z);

  private busy = false;
  private autoRotateEnabled = true;
  private autoBlend = 0;
  private idleTime = 0;
  /** Default distance adapted to the viewport so the whole tree fits on narrow screens. */
  private fitDistance = CAMERA_DEFAULT_DISTANCE;
  private defaultYaw = 0;
  private readonly fly = { yaw: 0, pitch: 0, distance: 0, tx: 0, ty: 0, tz: 0 };
  /** Resolver of the running flight's promise (settled early if a new flight replaces it). */
  private settleFlight: (() => void) | null = null;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly root: Object3D,
  ) {
    this.apply();
  }

  /** Recompute the fitted default distance for the current aspect ratio. */
  handleResize(): void {
    const halfFov = (this.camera.fov * Math.PI) / 360;
    const tanH = Math.tan(halfFov) * this.camera.aspect;
    // Fit the tree and the gift boxes on both sides of it (M4), whichever is wider.
    const needed = Math.max(
      TREE_RADIUS / (CAMERA_FIT_WIDTH * tanH),
      CAMERA_FIT_HALF_WIDTH / (CAMERA_FIT_WIDTH * tanH) + CAMERA_FIT_DEPTH,
    );
    const prevFit = this.fitDistance;
    this.fitDistance = clamp(Math.max(CAMERA_DEFAULT_DISTANCE, needed), DISTANCE_MIN, DISTANCE_MAX);
    // Keep the user's relative zoom when the viewport changes (rotation, URL bar).
    if (!this.busy)
      this.distance = clamp(
        (this.distance / prevFit) * this.fitDistance,
        DISTANCE_MIN,
        DISTANCE_MAX,
      );
    this.apply();
  }

  getDefaultDistance(): number {
    return this.fitDistance;
  }

  /** Yaw used by restoreDefault (plan 06 sets this so card 1 faces the camera). */
  setDefaultYaw(yaw: number): void {
    this.defaultYaw = yaw;
  }

  rotateBy(deltaYaw: number): void {
    if (this.busy) return;
    this.yaw += deltaYaw;
    this.yawVelocity = 0;
  }

  /** Release inertia in rad/s. */
  fling(yawVelocity: number): void {
    if (this.busy) return;
    this.yawVelocity = yawVelocity;
  }

  setPitch(p: number): void {
    if (this.busy) return;
    this.pitch = clamp(p, Math.max(PITCH_MIN, this.minPitch(this.distance)), PITCH_MAX);
  }

  /** Lowest pitch that keeps the camera CAMERA_MIN_HEIGHT above the ground at `distance`. */
  minPitch(distance: number): number {
    const s = (CAMERA_MIN_HEIGHT - this.target.y) / Math.max(distance, 1e-3);
    return Math.asin(clamp(s, -1, 1));
  }

  /** factor > 1 zooms in (distance shrinks). */
  zoomBy(factor: number): void {
    if (this.busy || !(factor > 0)) return;
    this.distance = clamp(this.distance / factor, DISTANCE_MIN, DISTANCE_MAX);
  }

  /** Immediately set yaw (debug / e2e). */
  setYaw(yaw: number): void {
    this.yaw = yaw;
    this.yawVelocity = 0;
    this.apply();
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotateEnabled = enabled;
    if (!enabled) this.autoBlend = 0;
  }

  /** Call on any user input: stops auto-rotate immediately and restarts the idle timer. */
  notifyInteraction(): void {
    this.idleTime = 0;
    this.autoBlend = 0;
  }

  isBusy(): boolean {
    return this.busy;
  }

  getState(): RigState {
    return {
      yaw: this.yaw,
      pitch: this.pitch,
      distance: this.distance,
      target: { x: this.target.x, y: this.target.y, z: this.target.z },
    };
  }

  flyTo(opts: FlyToOptions): Promise<void> {
    const f = this.fly;
    f.yaw = this.yaw;
    f.pitch = this.pitch;
    f.distance = this.distance;
    f.tx = this.target.x;
    f.ty = this.target.y;
    f.tz = this.target.z;
    const to = {
      yaw: opts.yaw === undefined ? this.yaw : this.yaw + shortestAngle(this.yaw, opts.yaw),
      pitch: clamp(opts.pitch ?? this.pitch, PITCH_MIN, PITCH_MAX),
      distance: opts.distance ?? this.distance,
      tx: opts.target?.x ?? this.target.x,
      ty: opts.target?.y ?? this.target.y,
      tz: opts.target?.z ?? this.target.z,
    };
    this.busy = true;
    this.yawVelocity = 0;
    this.autoBlend = 0;
    gsap.killTweensOf(f);
    // A replaced flight never completes: settle its promise now, or whoever awaits it (a card
    // close, a gift restore) would hang forever with gestures still locked.
    const replaced = this.settleFlight;
    this.settleFlight = null;
    replaced?.();
    return new Promise((resolve) => {
      this.settleFlight = resolve;
      gsap.to(f, {
        ...to,
        duration: opts.duration ?? CAMERA_FLY_S,
        ease: opts.ease ?? 'power2.inOut',
        onUpdate: () => {
          this.yaw = f.yaw;
          this.pitch = f.pitch;
          this.distance = f.distance;
          this.target.set(f.tx, f.ty, f.tz);
        },
        onComplete: () => {
          this.busy = false;
          this.idleTime = 0;
          if (this.settleFlight === resolve) this.settleFlight = null;
          resolve();
        },
      });
    });
  }

  restoreDefault(duration = CAMERA_FLY_S): Promise<void> {
    return this.flyTo({
      target: CAMERA_TARGET,
      distance: this.fitDistance,
      pitch: CAMERA_DEFAULT_PITCH,
      duration,
    });
  }

  /** Per-frame update. No allocations. */
  update(dt: number): void {
    if (!this.busy) {
      this.yawVelocity *= Math.pow(YAW_DAMPING, dt * 60);
      if (Math.abs(this.yawVelocity) < 1e-4) this.yawVelocity = 0;
      this.yaw += this.yawVelocity * dt;

      this.idleTime += dt;
      const wantAuto = this.autoRotateEnabled && this.idleTime >= AUTO_ROTATE_IDLE_S;
      if (wantAuto) this.autoBlend = Math.min(1, this.autoBlend + dt / AUTO_ROTATE_EASE_S);
      this.yaw += AUTO_ROTATE_SPEED * this.autoBlend * dt;
    }
    // Keep yaw bounded so float precision never degrades.
    if (this.yaw > 1000 || this.yaw < -1000) this.yaw %= TAU;
    this.apply();
  }

  private apply(): void {
    this.root.rotation.y = this.yaw;
    // Never let the camera sink under the ground (zoomed out + pitched down, or a flight).
    const pitch = Math.max(this.pitch, this.minPitch(this.distance));
    const cp = Math.cos(pitch);
    this.camera.position.set(
      this.target.x,
      this.target.y + Math.sin(pitch) * this.distance,
      this.target.z + cp * this.distance,
    );
    this.camera.lookAt(this.target);
  }

  /** The default yaw (used by debug restore helpers). */
  getDefaultYaw(): number {
    return this.defaultYaw;
  }
}
