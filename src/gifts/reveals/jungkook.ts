import gsap from 'gsap';
import { assetUrl, HEARTS_COUNT } from '@/config';
import { STRINGS } from '@/ui/strings';
import type { GiftReveal } from './types';

const HEART_COLORS = ['var(--red)', 'var(--heart-pink)', 'var(--gold)', 'var(--snow)'];

/** Jungkook (plan 07): rounded portrait, CSS hearts floating up, tap → bounce + bell. */
export function createJungkookReveal(): GiftReveal {
  let hearts: HTMLElement | null = null;
  let img: HTMLImageElement | null = null;
  return {
    mount(container, gift, ctx) {
      const fig = document.createElement('figure');
      fig.className = 'reveal-portrait';
      img = document.createElement('img');
      img.src = assetUrl(gift.image ?? '');
      img.alt = STRINGS.jungkookAlt;
      img.decoding = 'async';
      img.draggable = false;
      img.dataset.testid = 'reveal-image';
      fig.appendChild(img);
      const hint = document.createElement('p');
      hint.className = 'reveal-hint';
      hint.textContent = STRINGS.jungkookTapHint;
      container.append(fig, hint);
      const bounce = () => {
        if (!img) return;
        ctx.sfx('tap-bell');
        ctx.vibrate(15);
        gsap.killTweensOf(img);
        gsap.fromTo(
          img,
          { scale: 1, y: 0 },
          {
            keyframes: [
              { scale: 1.1, y: -14, duration: 0.16, ease: 'power2.out' },
              { scale: 0.97, y: 0, duration: 0.14, ease: 'power2.in' },
              { scale: 1, duration: 0.4, ease: 'elastic.out(1, 0.4)' },
            ],
          },
        );
      };
      fig.addEventListener('click', bounce);

      hearts = document.createElement('div');
      hearts.className = 'hearts';
      hearts.setAttribute('aria-hidden', 'true');
      if (!ctx.reducedMotion) {
        for (let i = 0; i < HEARTS_COUNT; i++) {
          const h = document.createElement('i');
          const size = 14 + Math.random() * 22;
          h.textContent = '❤';
          h.style.cssText = `left:${Math.random() * 96}%;font-size:${size}px;color:${HEART_COLORS[i % HEART_COLORS.length]};animation-duration:${4 + Math.random() * 4}s;animation-delay:${-Math.random() * 8}s;--sway:${(Math.random() - 0.5) * 80}px`;
          hearts.appendChild(h);
        }
      }
      ctx.stage.appendChild(hearts);
    },
    unmount() {
      if (img) gsap.killTweensOf(img);
      hearts?.remove();
      hearts = null;
      img = null;
    },
  };
}
