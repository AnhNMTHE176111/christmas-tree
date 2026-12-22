import gsap from 'gsap';
import {
  CapsuleGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  SphereGeometry,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TOY_FLOAT } from '@/config';
import { STRINGS } from '@/ui/strings';
import type { GiftReveal } from './types';

let cached: Mesh | null = null;

/**
 * The toy (plan 07): CapsuleGeometry(0.09, 0.42) + 2 × SphereGeometry(0.08), pastel pink
 * MeshPhysicalMaterial (clearcoat .6), merged into one mesh. Built once and reused so the second
 * reveal doesn't recompile shaders; the start screen (M5) can call this to warm it up.
 */
export function getToyMesh(): Mesh {
  if (cached) return cached;
  const shaft = new CapsuleGeometry(0.09, 0.42, 8, 20);
  const parts: BufferGeometry[] = [shaft];
  for (const s of [-1, 1]) {
    const ball = new SphereGeometry(0.08, 20, 14);
    ball.translate(s * 0.075, -0.27, 0.02);
    parts.push(ball);
  }
  const geo = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  geo.translate(0, 0.05, 0);
  const mat = new MeshPhysicalMaterial({
    color: TOY_FLOAT.color,
    roughness: 0.35,
    clearcoat: 0.6,
    clearcoatRoughness: 0.25,
    sheen: 0.4,
    emissive: TOY_FLOAT.color,
    emissiveIntensity: 0.45,
  });
  cached = new Mesh(geo, mat);
  cached.name = 'gift-toy';
  return cached;
}

/** Floating 3D toy above the box: slow spin + wobble, drag to rotate, "18+" badge. */
export function createToyReveal(): GiftReveal {
  let holder: Group | null = null;
  let off: (() => void) | null = null;
  let drag: HTMLElement | null = null;
  return {
    mount(container, _gift, ctx) {
      const mesh = getToyMesh();
      holder = new Group();
      holder.name = 'gift-toy-holder';
      holder.position.y = TOY_FLOAT.height;
      holder.add(mesh);
      mesh.rotation.set(0, 0, 0);
      ctx.scene3d.anchor.add(holder);
      const h = holder;
      h.scale.setScalar(0.001);
      const k = TOY_FLOAT.scale;
      gsap.to(h.scale, { x: k, y: k, z: k, duration: 0.6, ease: 'back.out(1.8)' });

      let spinVel = TOY_FLOAT.spin;
      let userSpin = 0;
      let tilt = 0;
      off = ctx.scene3d.onFrame((dt, time) => {
        const motion = ctx.reducedMotion ? 0.3 : 1;
        userSpin *= Math.pow(0.9, dt * 60);
        mesh.rotation.y += (spinVel * motion + userSpin) * dt;
        mesh.rotation.z = TOY_FLOAT.wobble * motion * Math.sin(time * 1.7) + tilt;
        h.position.y = TOY_FLOAT.height + 0.04 * motion * Math.sin(time * 1.3);
      });

      // Drag anywhere above the panel to spin / tilt the toy (gestures are locked during reveals).
      drag = document.createElement('div');
      drag.className = 'reveal-drag';
      drag.dataset.testid = 'toy-drag';
      let last: { x: number; y: number } | null = null;
      drag.addEventListener('pointerdown', (e) => {
        last = { x: e.clientX, y: e.clientY };
        spinVel = 0;
        drag!.setPointerCapture?.(e.pointerId);
      });
      drag.addEventListener('pointermove', (e) => {
        if (!last) return;
        const dx = e.clientX - last.x;
        const dy = e.clientY - last.y;
        last = { x: e.clientX, y: e.clientY };
        mesh.rotation.y += dx * 0.012;
        userSpin = dx * 0.6;
        tilt = Math.max(-0.6, Math.min(0.6, tilt + dy * 0.006));
      });
      const end = () => {
        if (!last) return;
        last = null;
        spinVel = TOY_FLOAT.spin;
        const o = { t: tilt };
        gsap.to(o, { t: 0, duration: 0.8, onUpdate: () => void (tilt = o.t) });
      };
      drag.addEventListener('pointerup', end);
      drag.addEventListener('pointercancel', end);
      ctx.stage.appendChild(drag);

      const badge = document.createElement('span');
      badge.className = 'reveal-badge';
      badge.dataset.testid = 'reveal-badge';
      badge.textContent = STRINGS.revealAdultBadge;
      ctx.panel.appendChild(badge);
      const hint = document.createElement('p');
      hint.className = 'reveal-hint';
      hint.textContent = STRINGS.toyDragHint;
      container.appendChild(hint);
    },
    unmount() {
      off?.();
      off = null;
      if (holder) {
        gsap.killTweensOf(holder.scale);
        holder.removeFromParent();
        holder.clear();
      }
      holder = null;
      drag?.remove();
      drag = null;
      document.querySelectorAll('.reveal-panel .reveal-badge').forEach((b) => b.remove());
    },
  };
}
