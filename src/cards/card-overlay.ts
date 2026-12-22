import './card-overlay.css';
import gsap from 'gsap';
import {
  assetUrl,
  CARD_CROSSFADE_S,
  CARD_OVERLAY_IN_S,
  CARD_OVERLAY_OUT_S,
  CONFETTI_PIECES,
  CONFETTI_S,
} from '@/config';
import { classifySwipe } from '@/interaction/gestures';
import type { CardContent } from '@/types';
import { ICONS } from '@/ui/icons';
import { cardNumberLabel, cardPagerLabel, STRINGS } from '@/ui/strings';
import { charmsFor, type ResolvedCharm } from './card-charms';
import { shouldShowTitle } from './card-title';
import { charmArtSvg, charmArtTop, keychainHardwareSvg } from './charm-svgs';

export interface CardOverlayView {
  card: CardContent;
  /** Top card (TOP_CARD_ID): special layout, no pager, "Yêu em ❤" closes. */
  isTop: boolean;
  /** Number of cards reachable with prev/next (hanging cards, plus the top card once the star is unlocked). */
  total: number;
}

export interface CardOverlayEvents {
  onRequestClose(): void;
  onRequestNavigate(step: 1 | -1): void;
}

export interface CardOverlay {
  open(view: CardOverlayView): Promise<void>;
  /** Crossfade to another card while open (prev/next). */
  swap(view: CardOverlayView): Promise<void>;
  close(): Promise<void>;
  isOpen(): boolean;
  currentId(): number | null;
  readonly element: HTMLElement;
}

const CONFETTI_COLORS = ['var(--gold)', 'var(--red)', 'var(--cream)', 'var(--pine-light)'];

/**
 * Card reading overlay (plan 06): DOM panel with photo + wish in 'side' or 'stack' layout, pager,
 * close, swipe left/right to navigate, swipe down to close, Esc / arrow keys on desktop.
 */
export function createCardOverlay(parent: HTMLElement, events: CardOverlayEvents): CardOverlay {
  const root = document.createElement('div');
  root.className = 'card-overlay';
  root.dataset.testid = 'card-overlay';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'card-number');
  root.hidden = true;
  root.innerHTML = `
    <div class="card-overlay__backdrop"></div>
    <div class="card-confetti" aria-hidden="true"></div>
    <article class="card-panel">
      <div class="card-charms card-charms--edge" aria-hidden="true"></div>
      <header class="card-panel__header">
        <span class="card-panel__number" id="card-number"></span>
        <button type="button" class="icon-btn card-panel__close" data-testid="card-close" aria-label="${STRINGS.cardClose}">${ICONS.close}</button>
      </header>
      <div class="card-panel__content">
        <figure class="card-panel__photo is-loading">
          <img data-testid="card-image" alt="" decoding="async" draggable="false" />
          <div class="card-charms card-charms--photo" aria-hidden="true"></div>
        </figure>
        <div class="card-panel__text">
          <h2 class="card-panel__title" data-testid="card-title"></h2>
          <p class="card-panel__message" data-testid="card-message"></p>
        </div>
      </div>
      <footer class="card-panel__pager">
        <button type="button" class="icon-btn" data-testid="card-prev" aria-label="${STRINGS.cardPrev}">${ICONS.prev}</button>
        <span class="card-panel__page" data-testid="card-page"></span>
        <button type="button" class="icon-btn" data-testid="card-next" aria-label="${STRINGS.cardNext}">${ICONS.next}</button>
      </footer>
      <button type="button" class="love-btn" data-testid="card-love" hidden>${STRINGS.topCardClose}</button>
    </article>`;
  parent.appendChild(root);

  const q = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const panel = q<HTMLElement>('.card-panel');
  const content = q<HTMLElement>('.card-panel__content');
  const number = q<HTMLElement>('.card-panel__number');
  const closeBtn = q<HTMLButtonElement>('.card-panel__close');
  const loveBtn = q<HTMLButtonElement>('.love-btn');
  const figure = q<HTMLElement>('.card-panel__photo');
  const img = q<HTMLImageElement>('img');
  const title = q<HTMLElement>('.card-panel__title');
  const message = q<HTMLElement>('.card-panel__message');
  const pager = q<HTMLElement>('.card-panel__pager');
  const page = q<HTMLElement>('.card-panel__page');
  const confetti = q<HTMLElement>('.card-confetti');
  const backdrop = q<HTMLElement>('.card-overlay__backdrop');
  const edgeCharms = q<HTMLElement>('.card-charms--edge');
  const photoCharms = q<HTMLElement>('.card-charms--photo');

  let open = false;
  const FIT_LEVELS = 3;
  let current: number | null = null;
  let transitioning = false;
  let charmUid = 0;

  // The loader preloads the handwriting face for Latin text (src/loader.ts DEFAULT_FONTS); also
  // fetch its Vietnamese subset now so the first card never swaps fonts mid-read.
  warmHandwriting();

  img.addEventListener('load', () => figure.classList.remove('is-loading'));
  img.addEventListener('error', () => figure.classList.remove('is-loading'));

  function render(view: CardOverlayView) {
    const { card, isTop, total } = view;
    current = card.id;
    panel.classList.toggle('layout-side', card.layout === 'side' && !isTop);
    panel.classList.toggle('layout-stack', card.layout === 'stack' || isTop);
    panel.classList.toggle('is-top', isTop);
    panel.dataset.layout = card.layout;
    panel.dataset.cardId = String(card.id);
    number.textContent = cardNumberLabel(card.id);
    title.textContent = card.title ?? '';
    // Plan 15: no second "Thiệp số N" under the header.
    title.hidden = !shouldShowTitle(card);
    message.textContent = card.message;
    const src = assetUrl(card.image);
    if (img.getAttribute('src') !== src) {
      figure.classList.add('is-loading');
      img.src = src;
    }
    img.alt = card.imageAlt ?? card.title ?? cardNumberLabel(card.id);
    if (img.complete && img.naturalWidth > 0) figure.classList.remove('is-loading');
    page.textContent = cardPagerLabel(card.id, total);
    pager.hidden = isTop;
    closeBtn.hidden = isTop;
    loveBtn.hidden = !isTop;
    q<HTMLElement>('.card-panel__text').scrollTop = 0;
    renderCharms(charmsFor(card.id, isTop));
    fitText();
    requestAnimationFrame(fitText);
    // The handwriting face may still be swapping in on the very first open.
    void document.fonts?.ready.then(() => {
      if (current === card.id) fitText();
    });
  }

  /**
   * Long wishes on short screens: tighten step by step (drop the blank ruled lines, then a smaller
   * hand, then a wider crop of a 'stack' photo) until the whole wish shows without scrolling.
   * The text box still scrolls if even the tightest level overflows.
   */
  function fitText() {
    const text = q<HTMLElement>('.card-panel__text');
    let level = 0;
    for (; level <= FIT_LEVELS; level++) {
      panel.dataset.fit = String(level);
      if (text.clientHeight === 0) break;
      // The blank ruled lines under the wish may be cut off; the words themselves may not.
      const blank = parseFloat(getComputedStyle(message).paddingBottom) || 0;
      if (text.scrollHeight - blank <= text.clientHeight + 1) break;
    }
    if (level > FIT_LEVELS) panel.dataset.fit = String(FIT_LEVELS);
  }

  function renderCharms(charms: ResolvedCharm[]) {
    let edge = '';
    let photo = '';
    for (const c of charms) {
      const uid = `charm${++charmUid}`;
      const vars = `--tilt:${c.tilt}deg;--delay:${c.delay}s;--period:${c.period}s;--art-top:${charmArtTop(c.charm)}`;
      const cls = `charm charm--${c.style} charm--${c.position}`;
      if (c.style === 'hang') {
        edge += `<span class="${cls}" data-charm="${c.charm}" style="${vars}"><span class="charm__swing">${keychainHardwareSvg(uid)}${charmArtSvg(c.charm, 'hang', uid)}</span></span>`;
      } else {
        photo += `<span class="${cls}" data-charm="${c.charm}" style="${vars}">${charmArtSvg(c.charm, 'sticker', uid)}</span>`;
      }
    }
    edgeCharms.innerHTML = edge;
    photoCharms.innerHTML = photo;
  }

  function runConfetti() {
    confetti.replaceChildren();
    for (let i = 0; i < CONFETTI_PIECES; i++) {
      const p = document.createElement('i');
      const left = Math.random() * 100;
      const delay = Math.random() * 0.8;
      const dur = CONFETTI_S * (0.6 + Math.random() * 0.4);
      p.style.cssText = `left:${left}%;background:${CONFETTI_COLORS[i % CONFETTI_COLORS.length]};animation-delay:${delay}s;animation-duration:${dur}s;--drift:${(Math.random() - 0.5) * 120}px;--spin:${Math.random() * 720 - 360}deg`;
      p.addEventListener('animationend', () => p.remove(), { once: true });
      confetti.appendChild(p);
    }
  }

  function focusPrimary(isTop: boolean) {
    (isTop ? loveBtn : closeBtn).focus({ preventScroll: true });
  }

  const api: CardOverlay = {
    element: root,
    isOpen: () => open,
    currentId: () => current,
    open(view) {
      render(view);
      open = true;
      root.hidden = false;
      if (view.isTop) runConfetti();
      gsap.killTweensOf([panel, backdrop]);
      gsap.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: CARD_OVERLAY_IN_S });
      return new Promise((resolve) => {
        gsap.fromTo(
          panel,
          { y: 60, scale: 0.96, opacity: 0 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: CARD_OVERLAY_IN_S,
            ease: 'power3.out',
            onComplete: () => {
              focusPrimary(view.isTop);
              resolve();
            },
          },
        );
      });
    },
    swap(view) {
      transitioning = true;
      const half = CARD_CROSSFADE_S / 2;
      return new Promise((resolve) => {
        gsap
          .timeline({
            onComplete: () => {
              transitioning = false;
              resolve();
            },
          })
          .to([content, edgeCharms], { opacity: 0, duration: half, ease: 'power2.in' })
          .call(() => {
            render(view);
            if (view.isTop) runConfetti();
          })
          .to([content, edgeCharms], { opacity: 1, duration: half, ease: 'power2.out' });
      });
    },
    close() {
      if (!open) return Promise.resolve();
      open = false;
      gsap.killTweensOf([panel, backdrop]);
      gsap.to(backdrop, { opacity: 0, duration: CARD_OVERLAY_OUT_S });
      return new Promise((resolve) => {
        gsap.to(panel, {
          y: 60,
          scale: 0.96,
          opacity: 0,
          duration: CARD_OVERLAY_OUT_S,
          ease: 'power2.in',
          onComplete: () => {
            root.hidden = true;
            confetti.replaceChildren();
            current = null;
            resolve();
          },
        });
      });
    },
  };

  // ---- Input
  const requestClose = () => open && !transitioning && events.onRequestClose();
  const requestNav = (step: 1 | -1) =>
    open && !transitioning && !panel.classList.contains('is-top') && events.onRequestNavigate(step);
  closeBtn.addEventListener('click', requestClose);
  loveBtn.addEventListener('click', requestClose);
  q<HTMLButtonElement>('[data-testid="card-prev"]').addEventListener('click', () => requestNav(-1));
  q<HTMLButtonElement>('[data-testid="card-next"]').addEventListener('click', () => requestNav(1));
  window.addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape') requestClose();
    else if (e.key === 'ArrowLeft') requestNav(-1);
    else if (e.key === 'ArrowRight') requestNav(1);
  });

  // Swipe on the panel: left/right = navigate, down = close. Vertical scrolling of long text uses
  // the browser (pointercancel), so swipe-down only triggers outside the scrolled text.
  let start: { x: number; y: number; t: number; id: number } | null = null;
  panel.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    start = { x: e.clientX, y: e.clientY, t: e.timeStamp || performance.now(), id: e.pointerId };
  });
  panel.addEventListener('pointercancel', () => (start = null));
  panel.addEventListener('pointerup', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dir = classifySwipe(
      start,
      { x: e.clientX, y: e.clientY },
      (e.timeStamp || performance.now()) - start.t,
    );
    start = null;
    if (dir === 'left') requestNav(1);
    else if (dir === 'right') requestNav(-1);
    else if (dir === 'down') requestClose();
  });

  return api;
}

/** Loads both subsets (Latin + Vietnamese) of the handwriting font; never throws. */
function warmHandwriting() {
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  if (!fonts || typeof fonts.load !== 'function') return;
  fonts.load(HANDWRITING_FONT, 'Nguyệt thương những ấy').catch(() => undefined);
}

const HANDWRITING_FONT = '400 1em "Patrick Hand"';
