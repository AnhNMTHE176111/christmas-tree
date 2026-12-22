import gsap from 'gsap';
import { assetUrl } from '@/config';
import { STRINGS } from '@/ui/strings';
import type { GiftReveal } from './types';

/**
 * Frog hotpot (plan 07; was chicken feet until 2026-12-22): photo + a perforated "PHIẾU ĐỔI QUÀ"
 * voucher; tapping the voucher slams a red "ĐÃ NHẬN" stamp on it (effect only, not persisted).
 */
export function createFrogHotpotReveal(): GiftReveal {
  let voucher: HTMLButtonElement | null = null;
  return {
    mount(container, gift, ctx) {
      const fig = document.createElement('figure');
      fig.className = 'reveal-photo reveal-photo--wide';
      const img = document.createElement('img');
      img.src = assetUrl(gift.image ?? '');
      img.alt = STRINGS.frogHotpotAlt;
      img.decoding = 'async';
      img.draggable = false;
      img.dataset.testid = 'reveal-image';
      fig.appendChild(img);

      voucher = document.createElement('button');
      voucher.type = 'button';
      voucher.className = 'voucher';
      voucher.dataset.testid = 'voucher';
      voucher.innerHTML = `
        <span class="voucher__kicker">${STRINGS.voucherKicker}</span>
        <span class="voucher__item">${STRINGS.voucherItem}</span>
        <span class="voucher__terms">${STRINGS.voucherTerms}</span>
        <span class="voucher__no">${STRINGS.voucherNo}</span>
        <span class="voucher__stamp" data-testid="voucher-stamp" hidden>${STRINGS.voucherStamp}</span>`;
      const stamp = voucher.querySelector('.voucher__stamp') as HTMLElement;
      voucher.addEventListener('click', () => {
        if (!stamp.hidden) return;
        stamp.hidden = false;
        ctx.sfx('tap-bell');
        ctx.vibrate([20, 30, 40]);
        if (ctx.reducedMotion) return;
        gsap.fromTo(
          stamp,
          { scale: 2.4, opacity: 0, rotate: -28 },
          { scale: 1, opacity: 0.92, rotate: -14, duration: 0.32, ease: 'power4.in' },
        );
        gsap.fromTo(
          voucher,
          { x: 0 },
          { keyframes: { x: [0, -5, 4, -2, 0] }, duration: 0.3, delay: 0.3 },
        );
      });
      const hint = document.createElement('p');
      hint.className = 'reveal-hint';
      hint.textContent = STRINGS.voucherTapHint;
      container.append(fig, voucher, hint);
    },
    unmount() {
      if (voucher) gsap.killTweensOf([voucher, voucher.querySelector('.voucher__stamp')]);
      voucher = null;
    },
  };
}
