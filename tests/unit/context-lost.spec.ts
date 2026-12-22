// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTO_RELOAD_WINDOW_MS, handleContextLoss } from '@/ui/context-lost';
import { STRINGS } from '@/ui/strings';

function setup(nowMs = 100_000) {
  const canvas = document.createElement('canvas');
  const parent = document.createElement('div');
  const store = new Map<string, string>();
  const session = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  let t = nowMs;
  const onLost = vi.fn();
  const reload = vi.fn();
  handleContextLoss({ canvas, parent, onLost, reload, session, now: () => t });
  return { canvas, parent, onLost, reload, advance: (ms: number) => (t += ms) };
}

const lose = (c: HTMLCanvasElement) => {
  const e = new Event('webglcontextlost', { cancelable: true });
  c.dispatchEvent(e);
  return e;
};

describe('handleContextLoss', () => {
  beforeEach(() => document.body.replaceChildren());

  it('prevents the default (allows restore), stops the app and shows one polite note', () => {
    const s = setup();
    const e = lose(s.canvas);
    expect(e.defaultPrevented).toBe(true);
    expect(s.onLost).toHaveBeenCalledTimes(1);
    lose(s.canvas);
    const notes = s.parent.querySelectorAll('[data-testid="context-lost"]');
    expect(notes).toHaveLength(1);
    expect(notes[0]!.textContent).toContain(STRINGS.contextLostMessage);
    (notes[0]!.querySelector('button') as HTMLButtonElement).click();
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it('reloads by itself when the context comes back, but never in a loop', () => {
    const s = setup();
    lose(s.canvas);
    s.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(s.reload).toHaveBeenCalledTimes(1);
    // Lost again right after the reload: no second automatic reload inside the window.
    s.advance(AUTO_RELOAD_WINDOW_MS - 1);
    s.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(s.reload).toHaveBeenCalledTimes(1);
    s.advance(2);
    s.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(s.reload).toHaveBeenCalledTimes(2);
  });
});
