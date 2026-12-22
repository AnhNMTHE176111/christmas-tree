import { TOAST_MS } from '@/config';

export interface ToastOptions {
  /** Default TOAST_MS (2.5 s, plan 03). */
  durationMs?: number;
}

export interface Toast {
  /** Show a message; replaces any toast currently visible (max one at a time). */
  show(message: string, opts?: ToastOptions): void;
  hide(): void;
  readonly element: HTMLElement;
}

/**
 * Glass toast above the progress chip (plan 03). The lifetime is a real-time timer on purpose: it is
 * not an animation, and e2e speeds GSAP up 8× but still needs to read the toast.
 */
export function createToast(parent: HTMLElement): Toast {
  const el = document.createElement('div');
  el.className = 'toast';
  el.dataset.testid = 'toast';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  parent.appendChild(el);
  let timer: ReturnType<typeof setTimeout> | null = null;

  const hide = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    el.classList.remove('is-visible');
  };

  return {
    element: el,
    show(message, opts = {}) {
      if (timer !== null) clearTimeout(timer);
      el.textContent = message;
      // Restart the enter transition when replacing a visible toast.
      el.classList.remove('is-visible');
      void el.offsetWidth;
      el.classList.add('is-visible');
      timer = setTimeout(hide, opts.durationMs ?? TOAST_MS);
    },
    hide,
  };
}
