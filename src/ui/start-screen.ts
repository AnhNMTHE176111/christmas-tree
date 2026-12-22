import gsap from 'gsap';
import { clampPercent, startLoadingLabel, startPreparingLabel, STRINGS } from '@/ui/strings';

/**
 * Start screen (plan 10). The markup and its critical CSS live in index.html so the screen paints
 * before the JS bundle; this module only drives it. If the markup is missing (unit tests, or a
 * stripped index.html) it renders an equivalent one into `#start`.
 *
 * States: loading → (tap early → preparing) → ready → leaving → hidden.
 * The button is never `disabled` while loading — only `aria-disabled` — so an early tap is still a
 * real user gesture that can unlock audio; it then shows "Đang chuẩn bị… 73%" and the app enters
 * by itself once loading finishes.
 */

export type StartPhase = 'loading' | 'preparing' | 'ready' | 'leaving' | 'hidden';

export interface StartScreenOptions {
  recipientName: string;
  /** Music credit line (content.music.credit). Empty → the line is hidden. */
  credit?: string;
  /**
   * Called synchronously inside the first tap's event handler (pointerup or click), i.e. within the
   * user gesture: the place to call audio.unlock(). Runs once.
   */
  onTap?: () => void;
  /** Container; defaults to #start (created on <body> if absent). */
  root?: HTMLElement;
  /** Shorter exit animation (prefers-reduced-motion). */
  reducedMotion?: boolean;
}

export interface StartScreen {
  readonly el: HTMLElement;
  /** 0..1; never goes backwards. `label` replaces the "Đang tải… N%" line. */
  setProgress(p: number, label?: string): void;
  /** Loading finished: enable the button (pulse). If the user already tapped, nothing else to do. */
  enableStart(): void;
  /** Resolves on the first tap (early or not). */
  waitForTap(): Promise<void>;
  /** Show "Đang chuẩn bị… N%" on the button (used automatically after an early tap). */
  showPreparing(percent: number): void;
  /** Register another synchronous tap callback (same contract as options.onTap). */
  onTap(cb: () => void): void;
  /** Fade out + scale 1.05 over 500 ms (GSAP, so e2e timeScale applies), then hide. */
  hide(): Promise<void>;
  /** Hide instantly (debug skipStart). */
  hideNow(): void;
  phase(): StartPhase;
  tapped(): boolean;
}

const MARKUP = `
  <div class="start-snow start-snow--far" aria-hidden="true"></div>
  <div class="start-snow start-snow--near" aria-hidden="true"></div>
  <div class="start-hill" aria-hidden="true"></div>
  <div class="start-inner">
    <h1 id="start-title" class="start-title"></h1>
    <p class="start-subtitle" data-start-subtitle></p>
    <div class="start-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100"
      aria-valuenow="0" data-testid="start-progress"><div class="start-progress-fill" data-start-fill></div></div>
    <p class="start-percent" data-testid="start-percent" aria-live="polite"></p>
    <button type="button" class="start-button" data-testid="start-button" aria-disabled="true"></button>
  </div>
  <p class="start-credit" data-testid="music-credit"></p>`;

function resolveRoot(root?: HTMLElement): HTMLElement {
  if (root) return root;
  let el = document.getElementById('start');
  if (!el) {
    el = document.createElement('div');
    el.id = 'start';
    document.body.appendChild(el);
  }
  return el;
}

function q<T extends Element>(root: HTMLElement, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`start-screen: missing ${selector}`);
  return el;
}

export function createStartScreen(opts: StartScreenOptions): StartScreen {
  const el = resolveRoot(opts.root);
  if (!el.querySelector('[data-testid="start-button"]')) el.innerHTML = MARKUP;
  el.dataset.testid = 'start-screen';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-labelledby', 'start-title');
  el.hidden = false;

  const title = q<HTMLElement>(el, '.start-title');
  const subtitle = q<HTMLElement>(el, '[data-start-subtitle]');
  const bar = q<HTMLElement>(el, '[data-testid="start-progress"]');
  const fill = q<HTMLElement>(el, '[data-start-fill]');
  const percentEl = q<HTMLElement>(el, '[data-testid="start-percent"]');
  const button = q<HTMLButtonElement>(el, '[data-testid="start-button"]');
  const credit = q<HTMLElement>(el, '[data-testid="music-credit"]');

  // Title: "Giáng sinh của <span>{name}</span>" (textContent only: the name is never HTML).
  const name = document.createElement('span');
  name.className = 'start-title-name';
  name.dataset.startName = '';
  name.textContent = opts.recipientName.trim();
  title.replaceChildren(`${STRINGS.startTitlePrefix} `, name);
  subtitle.textContent = STRINGS.startSubtitle;
  bar.setAttribute('aria-label', STRINGS.startLoadingAria);
  button.textContent = STRINGS.startButton;
  button.disabled = false;
  button.setAttribute('aria-disabled', 'true');
  button.classList.remove('is-ready');
  const creditText = opts.credit?.trim() ?? '';
  credit.textContent = creditText;
  credit.hidden = creditText === '';

  let phase: StartPhase = 'loading';
  let progress = 0;
  let isTapped = false;
  const tapCallbacks: Array<() => void> = [];
  if (opts.onTap) tapCallbacks.push(opts.onTap);
  let resolveTap!: () => void;
  const tapPromise = new Promise<void>((r) => (resolveTap = r));

  const renderProgress = (label?: string) => {
    const pct = clampPercent(progress * 100);
    fill.style.transform = `scaleX(${progress})`;
    bar.setAttribute('aria-valuenow', String(pct));
    percentEl.textContent = label ?? startLoadingLabel(pct);
  };
  renderProgress();

  const showPreparing = (percent: number) => {
    if (phase === 'leaving' || phase === 'hidden') return;
    button.textContent = startPreparingLabel(percent);
  };

  const handleTap = (e: Event) => {
    if (isTapped || phase === 'leaving' || phase === 'hidden') return;
    // pointerup for touch/pen fires first and is a user activation; the click that follows is
    // ignored. Mouse uses click (pointerup from a mouse is not an activation-triggering event).
    if (e.type === 'pointerup' && (e as PointerEvent).pointerType === 'mouse') return;
    isTapped = true;
    for (const cb of tapCallbacks) {
      try {
        cb();
      } catch (err) {
        console.error('[xmas] start tap callback failed', err);
      }
    }
    if (phase === 'loading') {
      phase = 'preparing';
      button.classList.add('is-preparing');
      showPreparing(progress * 100);
    }
    resolveTap();
  };
  button.addEventListener('pointerup', handleTap);
  button.addEventListener('click', handleTap);

  const finishHide = () => {
    phase = 'hidden';
    el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
    button.removeEventListener('pointerup', handleTap);
    button.removeEventListener('click', handleTap);
  };

  return {
    el,
    setProgress(p, label) {
      const v = Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : 0;
      if (v > progress) progress = v;
      renderProgress(label);
      if (phase === 'preparing') showPreparing(progress * 100);
    },
    enableStart() {
      if (phase === 'leaving' || phase === 'hidden') return;
      progress = 1;
      renderProgress();
      phase = 'ready';
      button.setAttribute('aria-disabled', 'false');
      button.classList.remove('is-preparing');
      button.classList.add('is-ready');
      button.textContent = STRINGS.startButton;
    },
    waitForTap: () => tapPromise,
    showPreparing,
    onTap(cb) {
      tapCallbacks.push(cb);
    },
    hide() {
      if (phase === 'hidden') return Promise.resolve();
      phase = 'leaving';
      button.classList.remove('is-ready');
      return new Promise<void>((resolve) => {
        gsap.killTweensOf(el);
        gsap.to(el, {
          opacity: 0,
          scale: 1.05,
          duration: opts.reducedMotion ? 0.2 : 0.5,
          ease: 'power2.in',
          onComplete: () => {
            finishHide();
            resolve();
          },
        });
      });
    },
    hideNow() {
      gsap.killTweensOf(el);
      el.style.opacity = '0';
      finishHide();
      // Release a pending waitForTap() so a gated boot sequence can continue.
      resolveTap();
    },
    phase: () => phase,
    tapped: () => isTapped,
  };
}
