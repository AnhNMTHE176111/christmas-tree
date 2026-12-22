import gsap from 'gsap';
import { HINT_DELAY_S, HINT_SHOW_S } from '@/config';
import { ICONS } from './icons';
import { STRINGS } from './strings';

export interface DragHint {
  /** Schedule the hint (HINT_DELAY_S after entering the scene). */
  schedule(): void;
  /** Hide immediately (any drag). */
  dismiss(): void;
  readonly element: HTMLElement;
}

/**
 * First-visit hint "Kéo để xoay cây" (plan 03 §7 / plan 05): shown once, 1.5 s after entering the
 * scene, for 3 s; any drag hides it. `onDone` persists `seenHint`.
 */
export function createDragHint(parent: HTMLElement, onDone: () => void): DragHint {
  const el = document.createElement('div');
  el.className = 'drag-hint';
  el.dataset.testid = 'drag-hint';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<span class="drag-hint__icon">${ICONS.swipe}</span><span>${STRINGS.dragHint}</span>`;
  parent.appendChild(el);
  let done = false;
  let showCall: gsap.core.Tween | null = null;
  let hideCall: gsap.core.Tween | null = null;

  const finish = () => {
    if (done) return;
    done = true;
    showCall?.kill();
    hideCall?.kill();
    el.classList.remove('is-visible');
    onDone();
  };

  return {
    element: el,
    schedule() {
      if (done || showCall) return;
      showCall = gsap.delayedCall(HINT_DELAY_S, () => {
        if (done) return;
        el.classList.add('is-visible');
        hideCall = gsap.delayedCall(HINT_SHOW_S, finish);
      });
    },
    dismiss: finish,
  };
}
