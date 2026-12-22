import { STRINGS } from './strings';

export interface ContextLostOptions {
  canvas: HTMLCanvasElement;
  /** #ui layer. */
  parent: HTMLElement;
  /** Stop the render loop / save state before the page reloads. */
  onLost(): void;
  /** Default: location.reload(). */
  reload?: () => void;
  /** Session storage for the reload-loop guard (default window.sessionStorage). */
  session?: Pick<Storage, 'getItem' | 'setItem'> | null;
  now?: () => number;
}

/** Key + window of the guard: an automatic reload at most once per this many ms. */
export const AUTO_RELOAD_KEY = 'xmas-tree:ctx-reload';
export const AUTO_RELOAD_WINDOW_MS = 30_000;

/**
 * WebGL context loss (QA pass, iOS review): Safari can drop the GPU context of a backgrounded tab
 * under memory pressure. Rebuilding every texture / render target by hand is fragile, and all
 * progress already lives in localStorage, so: show a polite note and reload (automatically when the
 * browser restores the context, or on tap).
 */
export function handleContextLoss(opts: ContextLostOptions): void {
  const reload = opts.reload ?? (() => window.location.reload());
  const now = opts.now ?? (() => Date.now());
  const session = opts.session === undefined ? safeSession() : opts.session;
  // A GPU that keeps losing the context right after boot must not end in a reload loop: reload by
  // itself only if the previous automatic reload was more than AUTO_RELOAD_WINDOW_MS ago; otherwise
  // the note stays and the "Mở lại" button reloads on request.
  const autoReload = () => {
    try {
      const last = Number(session?.getItem(AUTO_RELOAD_KEY) ?? 0);
      if (Number.isFinite(last) && now() - last < AUTO_RELOAD_WINDOW_MS) return;
      session?.setItem(AUTO_RELOAD_KEY, String(now()));
    } catch {
      /* storage blocked: still reload once */
    }
    reload();
  };
  let note: HTMLElement | null = null;
  opts.canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault(); // allow 'webglcontextrestored'
      opts.onLost();
      if (note) return;
      note = document.createElement('div');
      note.className = 'context-lost';
      note.dataset.testid = 'context-lost';
      note.setAttribute('role', 'alert');
      const p = document.createElement('p');
      p.textContent = STRINGS.contextLostMessage;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'love-btn';
      btn.textContent = STRINGS.contextLostButton;
      btn.addEventListener('click', () => reload());
      note.append(p, btn);
      opts.parent.appendChild(note);
    },
    false,
  );
  opts.canvas.addEventListener('webglcontextrestored', () => autoReload(), false);
}

function safeSession(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
