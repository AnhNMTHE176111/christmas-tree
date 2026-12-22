import './fallback.css';
import { STRINGS } from '@/ui/strings';
import type { CardContent } from '@/types';

/**
 * WebGL detection + text-only fallback (plan 10). The fallback never loses content: it lists all
 * ten wishes as plain text.
 */

/** Minimal canvas surface used for detection (lets tests pass a fake). */
export interface CanvasLike {
  getContext(id: string): unknown;
}

/**
 * True if a WebGL2 context can be created on a scratch canvas. Never throws. WebGL1 is not enough:
 * three.js r163+ only renders with WebGL2, so a WebGL1-only browser gets the text fallback instead
 * of a crash.
 */
export function hasWebGL(
  createCanvas: () => CanvasLike = () => document.createElement('canvas'),
): boolean {
  try {
    const canvas = createCanvas();
    for (const id of ['webgl2']) {
      const ctx = canvas.getContext(id);
      if (ctx) {
        // Free the scratch context right away (iOS limits live contexts).
        const lose = (
          ctx as { getExtension?: (n: string) => { loseContext?: () => void } | null }
        ).getExtension?.('WEBGL_lose_context');
        lose?.loseContext?.();
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export interface FallbackOptions {
  cards: readonly Pick<CardContent, 'id' | 'title' | 'message'>[];
  recipientName?: string;
  /** Container; defaults to #fallback (created on <body> if absent). */
  root?: HTMLElement;
}

/** Fill and show the fallback; hides the start screen and the canvas. Returns the container. */
export function showFallback(opts: FallbackOptions): HTMLElement {
  let el = opts.root ?? document.getElementById('fallback');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fallback';
    document.body.appendChild(el);
  }
  el.dataset.testid = 'fallback';
  el.classList.add('fallback-screen');
  el.setAttribute('role', 'main');

  const inner = document.createElement('div');
  inner.className = 'fallback-inner';

  if (opts.recipientName?.trim()) {
    const title = document.createElement('h1');
    title.className = 'fallback-title';
    title.textContent = `${STRINGS.startTitlePrefix} ${opts.recipientName.trim()}`;
    inner.appendChild(title);
  }

  const message = document.createElement('p');
  message.className = 'fallback-message';
  message.dataset.testid = 'fallback-message';
  message.textContent = STRINGS.fallbackMessage;
  inner.appendChild(message);

  const intro = document.createElement('p');
  intro.className = 'fallback-intro';
  intro.textContent = STRINGS.fallbackListIntro;
  inner.appendChild(intro);

  const list = document.createElement('ol');
  list.className = 'fallback-list';
  for (const card of [...opts.cards].sort((a, b) => a.id - b.id)) {
    const item = document.createElement('li');
    item.className = 'fallback-wish';
    item.dataset.testid = 'fallback-wish';
    item.dataset.cardId = String(card.id);

    const num = document.createElement('span');
    num.className = 'fallback-wish-number';
    num.textContent = String(card.id);
    item.appendChild(num);

    const body = document.createElement('div');
    body.className = 'fallback-wish-body';
    if (card.title?.trim()) {
      const h = document.createElement('h2');
      h.className = 'fallback-wish-title';
      h.textContent = card.title;
      body.appendChild(h);
    }
    const p = document.createElement('p');
    p.className = 'fallback-wish-message';
    p.textContent = card.message;
    body.appendChild(p);
    item.appendChild(body);
    list.appendChild(item);
  }
  inner.appendChild(list);

  el.replaceChildren(inner);
  el.hidden = false;
  el.removeAttribute('aria-hidden');

  const start = document.getElementById('start');
  if (start) start.hidden = true;
  const canvas = document.getElementById('scene');
  if (canvas) canvas.hidden = true;
  return el;
}
