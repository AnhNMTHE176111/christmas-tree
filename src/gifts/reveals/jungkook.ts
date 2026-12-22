import './legend.css';
import gsap from 'gsap';
import { assetUrl } from '@/config';
import { STRINGS } from '@/ui/strings';
import { createLegendCanvas, type LegendCanvas, type LegendFxState } from './legend-canvas';
import {
  LEGEND_BURST_AT,
  LEGEND_CARD_AT,
  LEGEND_LAND_AT,
  LEGEND_TIMELINE as T,
  legendCardLayout,
  type LegendLayout,
  type LegendPhase,
  type LegendViewport,
} from './legend-fx';
import type { GiftReveal } from './types';

/** Card corner radius / gradient border width (px). */
const RADIUS = 18;
const BORDER = 5;
/** Max parallax tilt (deg) while dragging; idle auto-tilt amplitude. */
const TILT = { dragX: 10, dragY: 16, autoX: 4, autoY: 7 };
const BURST_SPARKS = 110;
const CHARGE_DOTS = 80;
const EDGE_SPARKS = 46;

/** The reveal's root node; `legendTime()` (GSAP seconds since mount) lets tests / probes sync to beats. */
export type LegendElement = HTMLElement & { legendTime?: () => number };

/**
 * Where the reveal panel's top edge will be. The panel is still hidden while `mount` runs (the host
 * shows it once the promise resolves), so it is measured unhidden but invisible for one layout.
 */
function panelTopOf(panel: HTMLElement): number {
  if (!panel.hidden) return panel.offsetTop;
  const vis = panel.style.visibility;
  panel.style.visibility = 'hidden';
  panel.hidden = false;
  const top = panel.offsetTop;
  panel.hidden = true;
  panel.style.visibility = vis;
  return top;
}

/**
 * Jungkook (plan 07, reworked 2026-12-22 after owner feedback "hiệu ứng tím lóe sáng … giống như
 * mở card xịn"): a gacha-style legendary card pull. Anticipation (dim, purple glow, light sucked
 * in) → white-violet flash, god-rays, shockwave, sparks → the card spins in and lands with an
 * overshoot (gradient border, foil sweep, SSR badge, stars; the cut-out photo pops out of the top)
 * → idle (float, foil loop, aura, drifting sparkles/hearts, drag/auto parallax). Tap → bounce + bell.
 * DOM/CSS card + two canvas2D layers (glow/rays behind, sparks in front). `mount` resolves once the card
 * has landed, so the panel slides in after the burst.
 */
export function createJungkookReveal(): GiftReveal {
  let root: HTMLElement | null = null;
  let tl: gsap.core.Timeline | null = null;
  let fx: LegendCanvas | null = null;
  let off: (() => void) | null = null;
  let settle: (() => void) | null = null;
  const tweened: object[] = [];

  return {
    mount(container, gift, ctx) {
      const reduced = ctx.reducedMotion;
      const el: LegendElement = document.createElement('div');
      const t0 = gsap.globalTimeline.time();
      el.legendTime = () => gsap.globalTimeline.time() - t0;
      root = el;
      el.className = 'legend';
      el.dataset.testid = 'legend';
      el.innerHTML = `
        <div class="legend__dim"></div>
        <div class="legend__aura"></div>
        <canvas class="legend__fx" aria-hidden="true"></canvas>
        <div class="legend__pos" data-testid="legend-card">
          <div class="legend__float">
            <div class="legend__spin">
              <div class="legend__bounce">
                <div class="legend__tilt">
                  <div class="legend__face legend__face--back" aria-hidden="true"><span>✦</span></div>
                  <div class="legend__face legend__face--front">
                    <div class="legend__frame"><div class="legend__inner"></div></div>
                    <div class="legend__figure-clip"><img class="legend__figure" data-testid="reveal-image" /></div>
                    <div class="legend__foil" aria-hidden="true"><i class="legend__foil-band"></i><i class="legend__glint"></i></div>
                    <span class="legend__badge">${STRINGS.legendBadge}</span>
                    <div class="legend__plate">
                      <div class="legend__stars" aria-hidden="true"><i>★</i><i>★</i><i>★</i><i>★</i><i>★</i></div>
                      <div class="legend__name">${STRINGS.legendName}</div>
                      <div class="legend__rarity">${STRINGS.legendRarity}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <canvas class="legend__fx legend__fx--front" aria-hidden="true"></canvas>
        <div class="legend__flash"></div>`;
      const q = <E extends Element = HTMLElement>(sel: string) => el.querySelector(sel) as E;
      const dim = q('.legend__dim');
      const aura = q('.legend__aura');
      const canvas = q<HTMLCanvasElement>('.legend__fx');
      const front = q<HTMLCanvasElement>('.legend__fx--front');
      const pos = q('.legend__pos');
      const spin = q('.legend__spin');
      const bounce = q('.legend__bounce');
      const tilt = q('.legend__tilt');
      const img = q<HTMLImageElement>('.legend__figure');
      const glint = q('.legend__glint');
      const badge = q('.legend__badge');
      const stars = Array.from(el.querySelectorAll<HTMLElement>('.legend__stars i'));
      const flash = q('.legend__flash');
      img.src = assetUrl(gift.image ?? '');
      img.alt = STRINGS.jungkookAlt;
      img.decoding = 'async';
      img.draggable = false;
      el.style.setProperty('--r', `${RADIUS}px`);
      el.style.setProperty('--b', `${BORDER}px`);
      el.classList.toggle('is-reduced', reduced);

      const hint = document.createElement('p');
      hint.className = 'reveal-hint';
      hint.textContent = STRINGS.jungkookTapHint;
      container.append(hint);
      ctx.stage.appendChild(el);

      // ---- Layout: centre the card (+ pop-out) in the free area above the panel.
      const panel = ctx.panel;
      const layer = panel.parentElement ?? ctx.stage;
      const view: LegendViewport = { width: 1, height: 1, top: 0, panelTop: 1 };
      let layout: LegendLayout | null = null;
      let hiddenTop = -1;
      let sizeKey = '';
      const applyLayout = () => {
        view.width = Math.max(1, layer.clientWidth);
        view.height = Math.max(1, layer.clientHeight);
        view.top = parseFloat(getComputedStyle(layer).paddingTop) || 0;
        const key = `${view.width}x${view.height}`;
        if (key !== sizeKey) {
          sizeKey = key;
          hiddenTop = -1;
          fx?.resize(view.width, view.height);
        }
        // offsetTop ignores the panel's intro transform, so the card doesn't chase the tween.
        if (!panel.hidden) view.panelTop = panel.offsetTop;
        else view.panelTop = hiddenTop >= 0 ? hiddenTop : (hiddenTop = panelTopOf(panel));
        const next = legendCardLayout(view);
        if (
          layout &&
          Math.abs(layout.cy - next.cy) < 0.5 &&
          Math.abs(layout.cx - next.cx) < 0.5 &&
          Math.abs(layout.width - next.width) < 0.5
        )
          return;
        layout = next;
        pos.style.left = `${next.cx - next.width / 2}px`;
        pos.style.top = `${next.cy - next.height / 2}px`;
        pos.style.width = `${next.width}px`;
        pos.style.height = `${next.height}px`;
        el.style.setProperty('--cx', `${next.cx}px`);
        el.style.setProperty('--cy', `${next.cy}px`);
        el.style.setProperty('--pop', `${next.pop}px`);
        el.style.setProperty('--cw', `${next.width}px`);
        el.style.setProperty('--aura', `${Math.round(next.height * 1.9)}px`);
        fx?.setCentre(next.cx, next.cy, next.width, next.height);
      };
      if (!reduced) fx = createLegendCanvas(canvas, front);
      else {
        canvas.remove();
        front.remove();
      }
      applyLayout();

      // ---- Phases (data-phase for tests; data-seen = every phase passed through).
      const seen: LegendPhase[] = [];
      const setPhase = (p: LegendPhase) => {
        el.dataset.phase = p;
        if (!seen.includes(p)) seen.push(p);
        el.dataset.seen = seen.join(',');
        el.classList.toggle('is-idle', p === 'idle');
      };
      let landed = false;
      const done = new Promise<void>((resolve) => (settle = resolve));
      const finishMount = () => {
        settle?.();
        settle = null;
      };

      const st: LegendFxState = { charge: 0, rays: 0, raysSpin: 0.7, ring: 0, drift: 0 };
      tweened.push(st, dim, aura, flash, spin, bounce, glint, badge, ...stars);
      ctx.sfx('reveal-legendary');
      if (reduced) {
        setPhase('card');
        landed = true;
        tl = gsap
          .timeline({ onComplete: () => setPhase('idle') })
          .fromTo(dim, { opacity: 0 }, { opacity: 1, duration: T.reduced * 0.7 }, 0)
          .fromTo(aura, { opacity: 0 }, { opacity: 1, duration: T.reduced }, 0)
          .fromTo(spin, { opacity: 0 }, { opacity: 1, duration: T.reduced, ease: 'power1.out' }, 0)
          .call(finishMount, [], T.reduced);
      } else {
        const burst = () => {
          setPhase('burst');
          fx?.spawnBurst(BURST_SPARKS);
          ctx.vibrate([20, 30, 70]);
        };
        const land = () => {
          landed = true;
          fx?.spawnEdge(EDGE_SPARKS);
          ctx.vibrate(18);
        };
        setPhase('charge');
        fx?.spawnCharge(CHARGE_DOTS);
        gsap.set(spin, { opacity: 0, scale: 0.25, rotationY: -540 });
        const B = LEGEND_BURST_AT;
        tl = gsap
          .timeline({ onComplete: () => setPhase('idle') })
          .fromTo(dim, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: 'power1.out' }, 0)
          .to(st, { charge: 1, duration: T.charge, ease: 'power1.in' }, 0)
          .call(burst, [], B)
          .fromTo(flash, { opacity: 0 }, { opacity: 1, duration: T.flashIn, ease: 'power1.in' }, B)
          .to(flash, { opacity: 0, duration: T.flashOut, ease: 'power2.out' }, B + T.flashIn)
          .to(st, { charge: 0, duration: 0.1 }, B)
          .fromTo(st, { ring: 0 }, { ring: 1, duration: T.ring, ease: 'power2.out' }, B)
          .fromTo(st, { rays: 0 }, { rays: 1, duration: 0.15, ease: 'power2.out' }, B)
          .to(st, { rays: 0.45, raysSpin: 0.14, duration: 1.4, ease: 'power2.inOut' }, B + 0.45)
          .fromTo(
            aura,
            { opacity: 0, scale: 0.4 },
            { opacity: 1, scale: 1, duration: 0.8, ease: 'power2.out' },
            B,
          )
          .call(() => setPhase('card'), [], LEGEND_CARD_AT)
          .to(spin, { opacity: 1, duration: 0.12 }, LEGEND_CARD_AT)
          .to(spin, { rotationY: 0, duration: T.cardSpin, ease: 'power3.out' }, LEGEND_CARD_AT)
          .to(spin, { scale: 1, duration: 0.9, ease: 'back.out(1.6)' }, LEGEND_CARD_AT)
          .call(land, [], LEGEND_LAND_AT)
          .fromTo(
            glint,
            { xPercent: -170 },
            { xPercent: 170, duration: 0.65, ease: 'power2.inOut' },
            LEGEND_LAND_AT - 0.2,
          )
          .fromTo(
            stars,
            { scale: 0, opacity: 0 },
            { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(3)', stagger: 0.07 },
            LEGEND_LAND_AT - 0.2,
          )
          .fromTo(
            badge,
            { scale: 2.4, opacity: 0 },
            { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2)' },
            LEGEND_LAND_AT - 0.05,
          )
          .to(st, { drift: 1, duration: 0.6 }, LEGEND_LAND_AT)
          .call(finishMount, [], B + T.panelAfterBurst)
          .call(() => setPhase('idle'), [], T.idle);
      }

      // ---- Drag parallax + tap bounce.
      let drag: { id: number; x0: number; y0: number; moved: boolean } | null = null;
      const goal = { x: 0, y: 0 };
      const cur = { x: 0, y: 0 };
      const onDown = (e: PointerEvent) => {
        drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
        pos.setPointerCapture?.(e.pointerId);
      };
      const onMove = (e: PointerEvent) => {
        if (!drag || e.pointerId !== drag.id || !layout) return;
        if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) drag.moved = true;
        const r = pos.getBoundingClientRect();
        const nx = Math.max(-1, Math.min(1, ((e.clientX - (r.left + r.width / 2)) / r.width) * 2));
        const ny = Math.max(-1, Math.min(1, ((e.clientY - (r.top + r.height / 2)) / r.height) * 2));
        goal.x = -ny * TILT.dragX;
        goal.y = nx * TILT.dragY;
      };
      let suppressClick = false;
      const onUp = (e: PointerEvent) => {
        if (!drag || e.pointerId !== drag.id) return;
        suppressClick = drag.moved;
        drag = null;
      };
      const onClick = () => {
        if (suppressClick) {
          suppressClick = false;
          return;
        }
        ctx.sfx('tap-bell');
        ctx.vibrate(15);
        fx?.spawnBurst(26, 0.3);
        gsap.killTweensOf(bounce);
        gsap.fromTo(
          bounce,
          { scale: 1, y: 0 },
          {
            keyframes: [
              { scale: 1.08, y: -16, duration: 0.16, ease: 'power2.out' },
              { scale: 0.97, y: 0, duration: 0.14, ease: 'power2.in' },
              { scale: 1, duration: 0.45, ease: 'elastic.out(1, 0.4)' },
            ],
          },
        );
      };
      pos.addEventListener('pointerdown', onDown);
      pos.addEventListener('pointermove', onMove);
      pos.addEventListener('pointerup', onUp);
      pos.addEventListener('pointercancel', onUp);
      pos.addEventListener('click', onClick);

      // ---- Per frame: layout check, canvas, parallax.
      let measuredAt = -Infinity;
      let shown = '';
      off = ctx.scene3d.onFrame((rawDt, time) => {
        const dt = rawDt * gsap.globalTimeline.timeScale();
        if (time - measuredAt > 0.25) {
          measuredAt = time;
          applyLayout();
        }
        fx?.frame(dt, st);
        if (!landed || reduced) return;
        if (!drag) {
          goal.x = TILT.autoX * Math.sin(time * 0.9);
          goal.y = TILT.autoY * Math.sin(time * 0.6 + 0.8);
        }
        const k = 1 - Math.exp(-rawDt * 8);
        cur.x += (goal.x - cur.x) * k;
        cur.y += (goal.y - cur.y) * k;
        const key = `${cur.x.toFixed(2)},${cur.y.toFixed(2)}`;
        if (key === shown) return;
        shown = key;
        tilt.style.transform = `rotateX(${cur.x.toFixed(2)}deg) rotateY(${cur.y.toFixed(2)}deg)`;
        // The figure slides a little against the tilt: depth parallax inside the frame.
        img.style.transform = `translate3d(${(-cur.y * 0.45).toFixed(2)}px, ${(cur.x * 0.45).toFixed(2)}px, 0) scale(1.05)`;
      });

      return done;
    },
    unmount() {
      settle?.();
      settle = null;
      tl?.kill();
      tl = null;
      if (tweened.length) gsap.killTweensOf(tweened);
      tweened.length = 0;
      off?.();
      off = null;
      fx?.dispose();
      fx = null;
      root?.remove(); // listeners live on removed nodes only
      root = null;
    },
  };
}
