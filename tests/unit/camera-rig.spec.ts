import { describe, expect, it } from 'vitest';
import { Group, PerspectiveCamera } from 'three';
import { CameraRig, shortestAngle } from '@/interaction/camera-rig';
import {
  AUTO_ROTATE_IDLE_S,
  CAMERA_DEFAULT_PITCH,
  CAMERA_MIN_HEIGHT,
  CAMERA_TARGET,
  DISTANCE_MAX,
  DISTANCE_MIN,
  PITCH_MAX,
  PITCH_MIN,
} from '@/config';

const makeRig = () => {
  const cam = new PerspectiveCamera(45, 430 / 932, 0.1, 100);
  const root = new Group();
  return { rig: new CameraRig(cam, root), root, cam };
};
const step = (rig: CameraRig, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) rig.update(1 / 60);
};

describe('CameraRig', () => {
  it('clamps zoom to [DISTANCE_MIN, DISTANCE_MAX]', () => {
    const { rig } = makeRig();
    rig.zoomBy(100);
    expect(rig.distance).toBe(DISTANCE_MIN);
    rig.zoomBy(0.001);
    expect(rig.distance).toBe(DISTANCE_MAX);
  });

  it('clamps pitch', () => {
    const { rig } = makeRig();
    rig.setPitch(5);
    expect(rig.pitch).toBe(PITCH_MAX);
    rig.setPitch(-5);
    expect(rig.pitch).toBe(PITCH_MIN);
  });

  it('never sinks the camera below the ground when zoomed out and pitched down', async () => {
    const { rig, cam } = makeRig();
    rig.zoomBy(0.001);
    rig.setPitch(-5);
    step(rig, 0.1);
    expect(cam.position.y).toBeGreaterThanOrEqual(CAMERA_MIN_HEIGHT - 1e-6);
    // Pitched down first, then zoomed out: still above ground.
    const b = makeRig();
    b.rig.zoomBy(100);
    b.rig.setPitch(-5);
    b.rig.zoomBy(0.001);
    step(b.rig, 0.1);
    expect(b.cam.position.y).toBeGreaterThanOrEqual(CAMERA_MIN_HEIGHT - 1e-6);
    // A flight asking for a low pitch far away is floored too.
    const c = makeRig();
    await c.rig.flyTo({ pitch: -1, distance: 40, duration: 0 });
    step(c.rig, 0.1);
    expect(c.cam.position.y).toBeGreaterThanOrEqual(CAMERA_MIN_HEIGHT - 1e-6);
  });

  it('fits the tree on a narrow portrait screen', () => {
    const { rig } = makeRig();
    rig.handleResize();
    expect(rig.getDefaultDistance()).toBeGreaterThan(7.2);
    expect(rig.getDefaultDistance()).toBeLessThanOrEqual(DISTANCE_MAX);
  });

  it('applies yaw to the root and decays inertia within ~1 s', () => {
    const { rig, root } = makeRig();
    rig.setAutoRotate(false);
    rig.fling(3);
    step(rig, 1);
    expect(Math.abs(rig.yawVelocity)).toBeLessThan(0.05);
    expect(root.rotation.y).toBeCloseTo(rig.yaw, 6);
    expect(rig.yaw).toBeGreaterThan(0.3);
  });

  it('auto-rotates only after the idle delay and stops on interaction', () => {
    const { rig } = makeRig();
    step(rig, AUTO_ROTATE_IDLE_S - 0.5);
    expect(rig.yaw).toBe(0);
    step(rig, 2);
    const y1 = rig.yaw;
    expect(y1).toBeGreaterThan(0);
    rig.notifyInteraction();
    step(rig, 1);
    expect(rig.yaw).toBeCloseTo(y1, 6);
  });

  it('shortestAngle wraps correctly', () => {
    expect(shortestAngle(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2);
    expect(shortestAngle(0, 2 * Math.PI - 0.1)).toBeCloseTo(-0.1);
    expect(shortestAngle(10 * Math.PI, 0.2)).toBeCloseTo(0.2);
  });
});

describe('CameraRig flights (intro / restore)', () => {
  it('a zero-duration flyTo applies instantly, clamps pitch and keeps the shortest yaw path', async () => {
    const { rig, cam } = makeRig();
    rig.setYaw(0.1);
    await rig.flyTo({ yaw: Math.PI * 2 - 0.1, pitch: 0.9, distance: 15, duration: 0 });
    expect(rig.isBusy()).toBe(false);
    expect(rig.pitch).toBe(PITCH_MAX);
    expect(rig.distance).toBe(15);
    expect(rig.yaw).toBeCloseTo(-0.1, 6);
    // The camera sits above the target when pitched up.
    rig.update(1 / 60);
    expect(cam.position.y).toBeGreaterThan(rig.target.y);
  });

  it('restoreDefault returns to the fitted default pose', async () => {
    const { rig } = makeRig();
    rig.handleResize();
    rig.zoomBy(2);
    rig.setPitch(0.3);
    await rig.restoreDefault(0);
    expect(rig.distance).toBeCloseTo(rig.getDefaultDistance(), 6);
    expect(rig.pitch).toBeCloseTo(CAMERA_DEFAULT_PITCH, 6);
    expect(rig.getState().target).toEqual(CAMERA_TARGET);
  });

  it('a flight replaced by another one still settles (awaiting code never hangs)', async () => {
    const { rig } = makeRig();
    let firstDone = false;
    const first = rig.flyTo({ distance: 9, duration: 10 }).then(() => (firstDone = true));
    const second = rig.flyTo({ distance: 12, duration: 0 });
    await first;
    await second;
    expect(firstDone).toBe(true);
    expect(rig.distance).toBe(12);
    expect(rig.isBusy()).toBe(false);
  });

  it('user input is ignored while a flight is running', () => {
    const { rig } = makeRig();
    void rig.flyTo({ distance: 9, duration: 10 });
    expect(rig.isBusy()).toBe(true);
    const before = rig.getState();
    rig.rotateBy(1);
    rig.fling(5);
    rig.zoomBy(2);
    rig.setPitch(0.3);
    expect(rig.yaw).toBe(before.yaw);
    expect(rig.yawVelocity).toBe(0);
    expect(rig.pitch).toBe(before.pitch);
  });

  it('resize keeps the relative zoom and the default yaw is remembered', () => {
    const { rig, cam } = makeRig();
    rig.handleResize();
    const fit = rig.getDefaultDistance();
    rig.zoomBy(1.25);
    const ratio = rig.distance / fit;
    cam.aspect = 1.6;
    cam.updateProjectionMatrix();
    rig.handleResize();
    expect(rig.distance / rig.getDefaultDistance()).toBeCloseTo(ratio, 6);
    rig.setDefaultYaw(1.2);
    expect(rig.getDefaultYaw()).toBe(1.2);
  });
});
