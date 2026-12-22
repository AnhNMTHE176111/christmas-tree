import gsap from 'gsap';
import { TEAR_STEPS } from './tear-machine';
import type { SwipeDir } from '@/types';
import { ICONS } from '@/ui/icons';
import { STRINGS, tearLabel } from '@/ui/strings';

export interface TearHint {
  /** Dim vignette around the focused box. */
  setBackdrop(on: boolean, duration: number): void;
  /** Show the arrow + label for tear step k (0-based); dots show progress. */
  show(step: number, dir: SwipeDir): void;
  hide(): void;
  /** Wrong swipe: the hint blinks red twice. */
  flashWrong(): void;
  readonly element: HTMLElement;
}

/**
 * Tear guidance (plan 07 step 3): 64 px arrow sliding in the swipe direction, Vietnamese label,
 * progress dots and a cancel ✕. Only the cancel button takes pointer events, so swipes reach the
 * canvas underneath.
 */
export function createTearHint(parent: HTMLElement, onCancel: () => void): TearHint {
  const root = document.createElement('div');
  root.className = 'tear-layer';
  root.innerHTML = `
    <div class="tear-backdrop"></div>
    <button type="button" class="icon-btn tear-cancel" data-testid="tear-cancel" aria-label="${STRINGS.tearCancel}" hidden>${ICONS.close}</button>
    <div class="tear-hint" data-testid="tear-hint" role="status" aria-live="polite" hidden>
      <div class="tear-hint__arrow">${ICONS.arrow}</div>
      <div class="tear-hint__label"></div>
      <div class="tear-hint__dots" aria-hidden="true">${'<i></i>'.repeat(TEAR_STEPS)}</div>
    </div>`;
  parent.appendChild(root);
  const backdrop = root.querySelector('.tear-backdrop') as HTMLElement;
  const cancel = root.querySelector('.tear-cancel') as HTMLButtonElement;
  const hint = root.querySelector('.tear-hint') as HTMLElement;
  const label = root.querySelector('.tear-hint__label') as HTMLElement;
  const dots = Array.from(root.querySelectorAll<HTMLElement>('.tear-hint__dots i'));
  cancel.addEventListener('click', () => onCancel());
  gsap.set(backdrop, { opacity: 0 });

  return {
    element: root,
    setBackdrop(on, duration) {
      gsap.killTweensOf(backdrop);
      gsap.to(backdrop, { opacity: on ? 1 : 0, duration, ease: 'power2.out' });
    },
    show(step, dir) {
      const wasHidden = hint.hidden;
      hint.hidden = false;
      cancel.hidden = false;
      hint.dataset.dir = dir;
      hint.dataset.step = String(step);
      label.textContent = tearLabel(dir);
      dots.forEach((d, i) => d.classList.toggle('is-done', i < step));
      dots.forEach((d, i) => d.classList.toggle('is-current', i === step));
      hint.classList.remove('is-wrong');
      gsap.killTweensOf(hint);
      gsap.fromTo(
        hint,
        { opacity: wasHidden ? 0 : 0.4, y: wasHidden ? 12 : 0, scale: wasHidden ? 0.96 : 0.92 },
        { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: 'back.out(2)' },
      );
    },
    hide() {
      gsap.killTweensOf(hint);
      hint.hidden = true;
      cancel.hidden = true;
      hint.classList.remove('is-wrong');
    },
    flashWrong() {
      hint.classList.remove('is-wrong');
      void hint.offsetWidth; // restart the CSS animation
      hint.classList.add('is-wrong');
    },
  };
}
