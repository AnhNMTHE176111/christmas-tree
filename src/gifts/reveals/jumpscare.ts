import gsap from 'gsap';
import { assetUrl, JUMPSCARE_REDUCED_S, JUMPSCARE_S } from '@/config';
import { STRINGS } from '@/ui/strings';
import type { GiftReveal } from './types';

/**
 * Jumpscare (plan 07): 1.5 s black full-screen scare (zoom 1.6 → 1 + CSS shake + sfx + vibrate),
 * then the cute "after" photo in the panel. Reduced motion: no zoom / shake, 0.8 s. Replays skip
 * the scare.
 */
export function createJumpscareReveal(): GiftReveal {
  let scare: HTMLElement | null = null;
  let photo: HTMLElement | null = null;
  return {
    async mount(container, gift, ctx) {
      photo = document.createElement('figure');
      photo.className = 'reveal-photo reveal-photo--after';
      const after = document.createElement('img');
      after.alt = STRINGS.jumpscareAfterAlt;
      after.decoding = 'async';
      after.draggable = false;
      after.dataset.testid = 'reveal-image';
      after.src = assetUrl(gift.extra?.after ?? gift.image ?? '');
      photo.appendChild(after);
      container.appendChild(photo);
      if (ctx.replay || !gift.image) return;

      scare = document.createElement('div');
      scare.className = 'scare';
      scare.dataset.testid = 'jumpscare';
      if (ctx.reducedMotion) scare.classList.add('is-reduced');
      const img = document.createElement('img');
      img.alt = STRINGS.jumpscareAlt;
      img.draggable = false;
      img.src = assetUrl(gift.image);
      scare.appendChild(img);
      ctx.stage.appendChild(scare);

      ctx.sfx('jumpscare');
      ctx.vibrate(200);
      if (!ctx.reducedMotion) {
        scare.classList.add('is-shaking');
        gsap.fromTo(img, { scale: 1.6 }, { scale: 1, duration: 0.45, ease: 'power4.out' });
      }
      await ctx.delay(ctx.reducedMotion ? JUMPSCARE_REDUCED_S : JUMPSCARE_S);
      const el = scare;
      if (!el) return;
      el.classList.remove('is-shaking');
      await new Promise<void>((resolve) =>
        gsap.to(el, { opacity: 0, duration: 0.35, ease: 'power2.in', onComplete: () => resolve() }),
      );
      el.remove();
      if (scare === el) scare = null;
    },
    unmount() {
      if (scare) gsap.killTweensOf([scare, scare.firstElementChild]);
      scare?.remove();
      photo?.remove();
      scare = null;
      photo = null;
    },
  };
}
