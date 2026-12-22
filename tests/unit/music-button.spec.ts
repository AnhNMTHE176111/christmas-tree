// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createMusicButton, type MusicButtonAudio } from '@/ui/music-button';

function fakeAudio(muted = false) {
  const listeners = new Set<() => void>();
  const a = {
    muted,
    playing: !muted,
    unlock: vi.fn(() => Promise.resolve()),
    setMuted(m: boolean) {
      a.muted = m;
      a.playing = !m;
      listeners.forEach((l) => l());
    },
    toggleMuted() {
      a.setMuted(!a.muted);
      return a.muted;
    },
    isMuted: () => a.muted,
    isPlaying: () => a.playing,
    onChange(cb: () => void) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    listeners,
  };
  return a satisfies MusicButtonAudio;
}

describe('music button', () => {
  it('renders a labelled toggle with aria-pressed = music on', () => {
    const root = document.createElement('div');
    const audio = fakeAudio();
    const b = createMusicButton(root, audio);
    const el = root.querySelector<HTMLButtonElement>('[data-testid="music-button"]');
    expect(el).toBe(b.element);
    expect(el?.getAttribute('aria-label')).toBe('Nhạc nền');
    expect(el?.getAttribute('aria-pressed')).toBe('true');
    expect(el?.classList.contains('is-playing')).toBe(true);
    expect(el?.querySelector('svg')).not.toBeNull();
  });

  it('applies initialMuted and reflects it', () => {
    const root = document.createElement('div');
    const audio = fakeAudio(false);
    const b = createMusicButton(root, audio, { initialMuted: true });
    expect(audio.muted).toBe(true);
    expect(b.element.getAttribute('aria-pressed')).toBe('false');
    expect(b.element.classList.contains('is-muted')).toBe(true);
    expect(b.element.classList.contains('is-playing')).toBe(false);
  });

  it('click toggles, reports to onToggle and unlocks on unmute', () => {
    const root = document.createElement('div');
    const audio = fakeAudio(false);
    const onToggle = vi.fn();
    const b = createMusicButton(root, audio, { initialMuted: false, onToggle });
    b.element.click();
    expect(onToggle).toHaveBeenLastCalledWith(true);
    expect(b.element.getAttribute('aria-pressed')).toBe('false');
    expect(audio.unlock).not.toHaveBeenCalled();
    b.element.click();
    expect(onToggle).toHaveBeenLastCalledWith(false);
    expect(b.element.getAttribute('aria-pressed')).toBe('true');
    expect(audio.unlock).toHaveBeenCalledTimes(1);
  });

  it('follows audio changes made elsewhere and cleans up on dispose', () => {
    const root = document.createElement('div');
    const audio = fakeAudio(false);
    const b = createMusicButton(root, audio);
    audio.setMuted(true);
    expect(b.element.getAttribute('aria-pressed')).toBe('false');
    b.dispose();
    expect(root.children).toHaveLength(0);
    expect(audio.listeners.size).toBe(0);
  });
});
