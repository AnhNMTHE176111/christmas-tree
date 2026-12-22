import { STRINGS, progressLabel } from '@/ui/strings';

export interface ProgressChip {
  update(viewed19: number, topUnlocked: boolean, topViewed: boolean): void;
  readonly element: HTMLElement;
}

/**
 * Bottom-centre progress pill (plan 03/06): "Đã mở X/6 thiệp" → "Chạm vào ngôi sao ✨" (gentle blink)
 * once the star is unlocked → "Đã đọc hết 7 thiệp ❤" after the top card has been read.
 */
export function createProgressChip(parent: HTMLElement): ProgressChip {
  const el = document.createElement('div');
  el.className = 'progress-chip';
  el.dataset.testid = 'progress-chip';
  el.setAttribute('aria-live', 'polite');
  parent.appendChild(el);
  return {
    element: el,
    update(viewed, unlocked, topViewed) {
      el.dataset.count = String(viewed);
      el.classList.toggle('is-star', unlocked && !topViewed);
      el.textContent = topViewed
        ? STRINGS.progressAllRead
        : unlocked
          ? STRINGS.progressDone
          : progressLabel(viewed);
    },
  };
}
