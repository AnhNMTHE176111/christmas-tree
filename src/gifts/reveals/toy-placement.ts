import { Plane, Ray, Vector3, type PerspectiveCamera } from 'three';
import type { ToyDims } from './toy-geometry';

/** Free screen area for the toy, in CSS px of the full-screen reveal layer. */
export interface ToyViewport {
  width: number;
  height: number;
  /** Top of the free area (safe area + padding). */
  top: number;
  /** Top edge of the reveal panel (= height while the panel is hidden). */
  panelTop: number;
}

export interface ToyFit {
  /** Distance (m) of the toy's plane in front of the camera. */
  distance: number;
  /** Fraction of the free height the toy may fill (upright, incl. wobble + bob). */
  fillHeight: number;
  /** Fraction of the screen width the toy may fill. */
  fillWidth: number;
  /** Tilt (rad) the fit must allow for: wobble + some drag tilt. */
  tilt: number;
  /** Bob amplitude as a fraction of the toy's half height. */
  bob: number;
}

/**
 * Screen Y (CSS px) the toy's centre should sit at: the middle of the phone screen while the panel
 * leaves ≥ 25 % of the height below it; as the panel grows taller, the target slides up (keeping
 * that 25 %) until it reaches the middle of the free area above the panel. Continuous, so a panel
 * that grows by a line (late font swap) only nudges the toy. Owner feedback 2026-12-22: "phải căn
 * giữa màn hình điện thoại".
 */
export function toyTargetY(v: ToyViewport): number {
  return Math.min(v.height / 2, Math.max((v.top + v.panelTop) / 2, v.panelTop - 0.25 * v.height));
}

/** Half extents (model units) of the upright toy on screen while spinning about Y and tilted by `tilt`. */
export function toyHalfExtents(d: ToyDims, tilt: number): { w: number; h: number } {
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  return { w: d.radiusXZ * c + d.halfHeight * s, h: d.halfHeight * c + d.radiusXZ * s };
}

const _ray = new Ray();
const _plane = new Plane();
const _dir = new Vector3();
const _fwd = new Vector3();

/**
 * Where to put the toy so its centre projects to (screen centre X, `targetY` — normally
 * {@link toyTargetY}) with the camera as it is now, and how big it may be. The toy floats on the
 * vertical plane `distance` in front of the camera: well in front of the opened box (so it never
 * cuts into it, or into the ground, however big it is drawn). Solved from scratch every frame, so
 * the toy stays screen-locked while the camera moves.
 */
export function solveToyPlacement(
  camera: PerspectiveCamera,
  distance: number,
  dims: ToyDims,
  view: ToyViewport,
  fit: ToyFit,
  targetY: number,
  out: Vector3,
): number {
  camera.updateMatrixWorld();
  _ray.origin.setFromMatrixPosition(camera.matrixWorld);
  camera.getWorldDirection(_fwd);
  // Horizontal view direction (the plane stays vertical, so the spin axis stays upright).
  _dir.copy(_fwd).setY(0);
  if (_dir.lengthSq() < 1e-8) _dir.set(0, 0, -1);
  _dir.normalize();
  _plane.setFromNormalAndCoplanarPoint(_dir, out.copy(_ray.origin).addScaledVector(_dir, distance));

  const ndcY = 1 - (2 * targetY) / view.height;
  _ray.direction.set(0, ndcY, 0.5).unproject(camera).sub(_ray.origin).normalize();
  if (!_ray.intersectPlane(_plane, out)) out.copy(_ray.origin).addScaledVector(_fwd, distance);

  const depth = Math.max(0.1, _fwd.dot(_dir.subVectors(out, _ray.origin)));
  const pxPerUnit = view.height / (2 * depth * Math.tan((camera.fov * Math.PI) / 360));
  const ext = toyHalfExtents(dims, fit.tilt);
  // Room above and below the target inside the free area (the target may be off its middle).
  const room = Math.min(targetY - view.top, view.panelTop - targetY);
  const byH = (fit.fillHeight * room) / (ext.h * (1 + fit.bob) * pxPerUnit);
  const byW = (fit.fillWidth * view.width) / 2 / (ext.w * pxPerUnit);
  return Math.max(0.01, Math.min(byH, byW));
}
