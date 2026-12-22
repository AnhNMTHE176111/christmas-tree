import gsap from 'gsap';
import { GIFT_CLOSE_S } from '@/config';
import type { GiftContent } from '@/types';
import { ICONS } from '@/ui/icons';
import { STRINGS } from '@/ui/strings';
import type { GiftReveal, RevealContext } from './reveals/types';

export interface RevealHost {
  /** Mount `reveal` and show the panel (after the reveal's own intro, if any). */
  open(
    reveal: GiftReveal,
    gift: GiftContent,
    ctx: Omit<RevealContext, 'stage' | 'panel'>,
  ): Promise<void>;
  close(): Promise<void>;
  isOpen(): boolean;
  /** Panel fully visible (title readable). */
  isShown(): boolean;
  readonly element: HTMLElement;
}

/**
 * Reveal overlay (plan 07): a full-screen stage + a glass panel in the lower half with title
 * (Dancing Script), reveal-specific body, caption and a ✕ (top-right of the panel).
 */
export function createRevealHost(parent: HTMLElement, onRequestClose: () => void): RevealHost {
  const root = document.createElement('div');
  root.className = 'reveal-layer';
  root.dataset.testid = 'reveal-layer';
  root.hidden = true;
  root.innerHTML = `
    <div class="reveal-stage"></div>
    <section class="reveal-panel" data-testid="reveal-panel" role="dialog" aria-modal="true" aria-labelledby="reveal-title" hidden>
      <button type="button" class="icon-btn reveal-panel__close" data-testid="reveal-close" aria-label="${STRINGS.revealClose}">${ICONS.close}</button>
      <h2 class="reveal-panel__title" id="reveal-title" data-testid="reveal-title"></h2>
      <div class="reveal-panel__body"></div>
      <p class="reveal-panel__caption" data-testid="reveal-caption"></p>
    </section>`;
  parent.appendChild(root);
  const stage = root.querySelector('.reveal-stage') as HTMLElement;
  const panel = root.querySelector('.reveal-panel') as HTMLElement;
  const title = root.querySelector('.reveal-panel__title') as HTMLElement;
  const body = root.querySelector('.reveal-panel__body') as HTMLElement;
  const caption = root.querySelector('.reveal-panel__caption') as HTMLElement;
  const closeBtn = root.querySelector('.reveal-panel__close') as HTMLButtonElement;

  let current: GiftReveal | null = null;
  let open = false;
  let shown = false;
  let token = 0;

  const requestClose = () => shown && onRequestClose();
  closeBtn.addEventListener('click', requestClose);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) requestClose();
  });

  return {
    element: root,
    isOpen: () => open,
    isShown: () => shown,
    async open(reveal, gift, ctx) {
      const my = ++token;
      current = reveal;
      open = true;
      shown = false;
      root.hidden = false;
      root.dataset.kind = gift.kind;
      panel.dataset.kind = gift.kind;
      panel.className = 'reveal-panel';
      panel.hidden = true;
      title.textContent = gift.title;
      caption.textContent = gift.caption;
      caption.hidden = !gift.caption;
      body.replaceChildren();
      stage.replaceChildren();
      await reveal.mount(body, gift, { ...ctx, stage, panel });
      if (my !== token) return;
      panel.hidden = false;
      gsap.killTweensOf(panel);
      await new Promise<void>((resolve) =>
        gsap.fromTo(
          panel,
          { y: 60, scale: 0.96, opacity: 0 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.42,
            ease: 'power3.out',
            onComplete: () => resolve(),
          },
        ),
      );
      if (my !== token) return;
      shown = true;
      closeBtn.focus({ preventScroll: true });
    },
    close() {
      if (!open) return Promise.resolve();
      token++;
      open = false;
      shown = false;
      gsap.killTweensOf(panel);
      return new Promise<void>((resolve) => {
        const done = () => {
          current?.unmount();
          current = null;
          body.replaceChildren();
          stage.replaceChildren();
          panel.hidden = true;
          root.hidden = true;
          resolve();
        };
        if (panel.hidden) return done();
        gsap.to(panel, {
          y: 60,
          scale: 0.96,
          opacity: 0,
          duration: GIFT_CLOSE_S,
          ease: 'power2.in',
          onComplete: done,
        });
      });
    },
  };
}
