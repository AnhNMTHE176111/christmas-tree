import type { Object3D, PerspectiveCamera } from 'three';
import type { SharedUniforms } from '@/scene/app-scene';
import type { GiftContent } from '@/types';

/** Sound hooks used by the gift flow (plan 08 wires real audio in M5). */
export type GiftSfx =
  'tap-bell' | 'paper-tear' | 'wrong-swipe' | 'gift-pop' | 'jumpscare' | 'reveal-legendary';

/** Lets a reveal float a small 3D object above the opened box (plan 07, used by `toy`). */
export interface RevealScene3D {
  /** Anchor above the opened box (moves with it). Children are removed by the reveal itself. */
  anchor: Object3D;
  shared: SharedUniforms;
  /** The scene camera (reveals that place 3D objects in screen terms project through it). */
  camera: PerspectiveCamera;
  /** Per-frame callback while mounted; returns an unsubscribe function. */
  onFrame(cb: (dt: number, time: number) => void): () => void;
}

export interface RevealContext {
  scene3d: RevealScene3D;
  /** Sound hook; `variant` picks a pitch variant (paper-tear 0..2). */
  sfx(name: GiftSfx, variant?: number): void;
  vibrate(pattern: number | number[]): void;
  /** prefers-reduced-motion or the debug flag `__xmas.flags.reducedMotion`. */
  reducedMotion: boolean;
  /** Showing an already-opened gift again (e.g. no jumpscare the second time). */
  replay: boolean;
  /** Full-screen layer between the canvas and the panel (scare image, hearts, drag area). */
  stage: HTMLElement;
  /** The glass panel (add classes / badge). */
  panel: HTMLElement;
  /** GSAP-timed delay (follows globalTimeline.timeScale like every other animation). */
  delay(seconds: number): Promise<void>;
}

/**
 * Plan 07 reveal interface. `mount` fills the panel body; if it returns a promise the host waits
 * for it before showing the panel (jumpscare plays its scare first). `unmount` must remove every
 * DOM node / 3D object / listener the reveal created.
 */
export interface GiftReveal {
  mount(container: HTMLElement, gift: GiftContent, ctx: RevealContext): void | Promise<void>;
  unmount(): void;
}
