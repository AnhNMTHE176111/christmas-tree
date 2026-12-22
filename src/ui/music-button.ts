import './music-button.css';
import { STRINGS } from './strings';

/** The slice of AppAudio (src/audio/audio.ts) the button needs; keeps it testable with a fake. */
export interface MusicButtonAudio {
  setMuted(muted: boolean): void;
  toggleMuted(): boolean;
  isMuted(): boolean;
  isPlaying(): boolean;
  unlock(): Promise<void>;
  onChange(cb: () => void): () => void;
}

export interface MusicButtonOptions {
  /** Muted state restored from the store; applied to the audio on mount. */
  initialMuted?: boolean;
  /** Called after every user toggle with the new muted value (persist via store.setMuted). */
  onToggle?: (muted: boolean) => void;
}

export interface MusicButton {
  readonly element: HTMLButtonElement;
  /** Re-read the audio state into the DOM (called automatically on audio changes). */
  sync(): void;
  dispose(): void;
}

/** Note icon + a slash that is only visible when muted (CSS). */
const NOTE_ICON =
  '<svg class="music-btn__icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<g class="music-btn__note"><path d="M9 18V5.5l11-2.5v12.5"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="17.5" cy="15.5" r="2.5" fill="currentColor"/></g>' +
  '<path class="music-btn__slash" d="M4 3.5l16 17"/>' +
  '</svg>';

/**
 * 44 px glass round music toggle in the top-right safe area (plan 03 §1, plan 08).
 * `aria-pressed="true"` means music is ON. Rotates slowly while the BGM plays; slashed when muted.
 */
export function createMusicButton(
  uiRoot: HTMLElement,
  audio: MusicButtonAudio,
  opts: MusicButtonOptions = {},
): MusicButton {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'music-btn';
  btn.dataset.testid = 'music-button';
  btn.setAttribute('aria-label', STRINGS.musicButton);
  btn.innerHTML = NOTE_ICON;

  if (opts.initialMuted !== undefined) audio.setMuted(opts.initialMuted);

  const sync = () => {
    const muted = audio.isMuted();
    btn.setAttribute('aria-pressed', String(!muted));
    btn.title = muted ? STRINGS.musicOffTitle : STRINGS.musicOnTitle;
    btn.classList.toggle('is-muted', muted);
    btn.classList.toggle('is-playing', !muted && audio.isPlaying());
  };

  const onClick = (e: Event) => {
    e.stopPropagation();
    const muted = audio.toggleMuted();
    // The click is a user gesture: if audio was never unlocked (e.g. debug skipStart), do it now.
    if (!muted) void audio.unlock();
    sync();
    opts.onToggle?.(muted);
  };
  // Keep taps on the button away from canvas gestures.
  const stop = (e: Event) => e.stopPropagation();

  btn.addEventListener('click', onClick);
  btn.addEventListener('pointerdown', stop);
  const off = audio.onChange(sync);
  uiRoot.appendChild(btn);
  sync();

  return {
    element: btn,
    sync,
    dispose() {
      off();
      btn.removeEventListener('click', onClick);
      btn.removeEventListener('pointerdown', stop);
      btn.remove();
    },
  };
}
