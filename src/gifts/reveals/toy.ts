import gsap from 'gsap';
import { Color, Group, Mesh, MeshPhysicalMaterial, Vector3 } from 'three';
import { TOY_FLOAT } from '@/config';
import { STRINGS } from '@/ui/strings';
import { buildToyGeometry, type ToyDims } from './toy-geometry';
import { solveToyPlacement, toyTargetY, type ToyViewport } from './toy-placement';
import type { GiftReveal } from './types';

let cached: Mesh | null = null;

/**
 * Studio key/rim light baked into the toy's shader (added as emissive), so its shape — glans,
 * coronal ridge, veins — reads clearly in the dark night scene without adding a scene light (which
 * would recompile every lit material).
 */
const STUDIO_LIGHT = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 sN = normalize(normal);
  vec3 sV = normalize(vViewPosition);
  vec3 sL = normalize(vec3(-0.5, 0.7, 0.55));
  float sWrap = max((dot(sN, sL) + 0.3) / 1.3, 0.0);
  vec3 sH = normalize(sL + sV);
  float sSpec = pow(max(dot(sN, sH), 0.0), 36.0);
  float sFill = max(dot(sN, normalize(vec3(0.7, -0.1, 0.6))), 0.0);
  float sRim = pow(1.0 - max(dot(sN, sV), 0.0), 3.0);
  vec3 sBase = diffuseColor.rgb;
  totalEmissiveRadiance += sBase * (${TOY_FLOAT.light.ambient.toFixed(3)} + ${TOY_FLOAT.light.key.toFixed(3)} * sWrap + ${TOY_FLOAT.light.fill.toFixed(3)} * sFill)
    + vec3(1.0, 0.86, 0.74) * (${TOY_FLOAT.light.spec.toFixed(3)} * sSpec)
    + vec3(1.0, 0.78, 0.6) * (${TOY_FLOAT.light.rim.toFixed(3)} * sRim);
}
`;

/**
 * The toy (plan 07, reworked 2026-12-22 after owner feedback): procedural upright model with a
 * clear glans + coronal ridge, veins and scrotum (see toy-geometry.ts), skin-tone silicone
 * MeshPhysicalMaterial (low clearcoat, mild sheen) lit by a baked studio light. One merged mesh,
 * built once and reused so the second reveal doesn't recompile shaders; main.ts warms it up.
 */
export function getToyMesh(): Mesh {
  if (cached) return cached;
  const geo = buildToyGeometry();
  const mat = new MeshPhysicalMaterial({
    color: TOY_FLOAT.color,
    roughness: 0.5,
    metalness: 0,
    clearcoat: 0.15,
    clearcoatRoughness: 0.4,
    sheen: 0.35,
    sheenRoughness: 0.6,
    sheenColor: new Color('#ffd7bd'),
  });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      STUDIO_LIGHT,
    );
  };
  cached = new Mesh(geo, mat);
  cached.name = 'gift-toy';
  return cached;
}

/** Spin axis / size info of the toy geometry (model units). */
export function toyDims(): ToyDims {
  return getToyMesh().geometry.userData.dims as ToyDims;
}

/** Floating 3D toy above the box: slow spin + wobble, drag to rotate, "18+" badge. */
export function createToyReveal(): GiftReveal {
  let holder: Group | null = null;
  let off: (() => void) | null = null;
  let drag: HTMLElement | null = null;
  let popTween: gsap.core.Tween | null = null;
  return {
    mount(container, _gift, ctx) {
      const mesh = getToyMesh();
      const dims = toyDims();
      holder = new Group();
      holder.name = 'gift-toy-holder';
      holder.add(mesh);
      mesh.rotation.set(0, 0, 0);
      const anchor = ctx.scene3d.anchor;
      anchor.add(holder);
      const h = holder;
      h.scale.setScalar(0.001);
      const pop = { k: 0 };
      popTween = gsap.to(pop, { k: 1, duration: 0.6, ease: 'back.out(1.8)' });

      // Placement (owner feedback 2026-12-22: centred on the phone screen, never behind the panel):
      // every frame, solve the world point (on a plane in front of the camera, between it and the
      // box) that projects to the target screen point and the scale that fits the free area, then
      // ease toward it (the camera is still flying in at first).
      const camera = ctx.scene3d.camera;
      const panel = ctx.panel;
      const layer = panel.parentElement ?? ctx.stage;
      const view: ToyViewport = { width: 1, height: 1, top: 0, panelTop: 1 };
      let measuredAt = -Infinity;
      const measure = (time: number) => {
        if (time - measuredAt < 0.2) return;
        measuredAt = time;
        view.width = Math.max(1, layer.clientWidth);
        view.height = Math.max(1, layer.clientHeight);
        view.top = parseFloat(getComputedStyle(layer).paddingTop) || 0;
        // offsetTop ignores the panel's intro transform, so the target doesn't chase the tween.
        view.panelTop = panel.hidden ? view.height : panel.offsetTop;
      };
      const anchorScale = new Vector3();
      const world = new Vector3();
      let screenY = 0;
      let worldScale = 0;
      let placed = false;

      let spinVel = TOY_FLOAT.spin;
      let userSpin = 0;
      let tilt = 0;
      off = ctx.scene3d.onFrame((dt, time) => {
        const motion = ctx.reducedMotion ? 0.3 : 1;
        userSpin *= Math.pow(0.9, dt * 60);
        mesh.rotation.y += (spinVel * motion + userSpin) * dt;
        mesh.rotation.z = TOY_FLOAT.wobble * motion * Math.sin(time * 1.7) + tilt;

        measure(time);
        anchor.updateWorldMatrix(true, false);
        anchor.getWorldScale(anchorScale);
        // Ease only the screen target and the size (they change when the panel shows); the world
        // position is solved from the current camera every frame, so the toy never lags behind
        // the camera's fly-in — not even at a few fps, where a world-space ease took seconds.
        const ease = placed ? 1 - Math.exp(-dt * 7) : 1;
        placed = true;
        screenY += (toyTargetY(view) - screenY) * ease;
        const scale = solveToyPlacement(
          camera,
          TOY_FLOAT.fit.distance,
          dims,
          view,
          TOY_FLOAT.fit,
          screenY,
          world,
        );
        worldScale += (scale - worldScale) * ease;
        const bob =
          TOY_FLOAT.fit.bob * dims.halfHeight * worldScale * motion * Math.sin(time * 1.3);
        h.position.copy(world).setY(world.y + bob);
        anchor.worldToLocal(h.position);
        h.scale.setScalar(Math.max(0.001, (worldScale * pop.k) / anchorScale.x));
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
      popTween?.kill();
      popTween = null;
      if (holder) {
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
