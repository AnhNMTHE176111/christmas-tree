import { describe, expect, it } from 'vitest';
import { Group, PerspectiveCamera } from 'three';
import { CameraRig, shortestAngle } from '@/interaction/camera-rig';
import { AUTO_ROTATE_IDLE_S, DISTANCE_MAX, DISTANCE_MIN, PITCH_MAX, PITCH_MIN } from '@/config';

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
