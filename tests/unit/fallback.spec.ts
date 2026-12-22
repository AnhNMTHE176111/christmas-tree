// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '@/content';
import { hasWebGL, showFallback } from '@/ui/fallback';
import { STRINGS } from '@/ui/strings';

describe('hasWebGL', () => {
  it('is true when webgl2 is available and frees the scratch context', () => {
    const loseContext = vi.fn();
    const getContext = vi.fn((id: string) =>
      id === 'webgl2' ? { getExtension: () => ({ loseContext }) } : null,
    );
    expect(hasWebGL(() => ({ getContext }))).toBe(true);
    expect(getContext).toHaveBeenCalledWith('webgl2');
    expect(loseContext).toHaveBeenCalled();
  });

  it('is false with WebGL1 only (three.js r163+ needs WebGL2)', () => {
    const getContext = vi.fn((id: string) => (id === 'webgl' ? {} : null));
    expect(hasWebGL(() => ({ getContext }))).toBe(false);
    expect(getContext.mock.calls.map((c) => c[0])).toEqual(['webgl2']);
  });

  it('is false when no context can be created', () => {
    expect(hasWebGL(() => ({ getContext: () => null }))).toBe(false);
  });

  it('is false (not throwing) when getContext throws', () => {
    expect(
      hasWebGL(() => ({
        getContext: () => {
          throw new Error('blocked');
        },
      })),
    ).toBe(false);
    expect(
      hasWebGL(() => {
        throw new Error('no canvas');
      }),
    ).toBe(false);
  });
});

describe('showFallback', () => {
  beforeEach(() => {
    document.body.innerHTML =
      '<canvas id="scene"></canvas><div id="start">s</div><div id="fallback" hidden></div>';
  });

  it('shows the polite message and all 7 wishes in order', () => {
    const el = showFallback({ cards: content.cards, recipientName: content.recipientName });
    expect(el.id).toBe('fallback');
    expect(el.hidden).toBe(false);
    expect(el.dataset.testid).toBe('fallback');
    expect(el.textContent).toContain(STRINGS.fallbackMessage);
    const wishes = [...el.querySelectorAll<HTMLElement>('[data-testid="fallback-wish"]')];
    expect(wishes).toHaveLength(7);
    expect(wishes.map((w) => w.dataset.cardId)).toEqual(
      Array.from({ length: 7 }, (_, i) => String(i + 1)),
    );
    for (const card of content.cards) {
      const w = wishes[card.id - 1]!;
      expect(w.querySelector('.fallback-wish-number')!.textContent).toBe(String(card.id));
      expect(w.querySelector('.fallback-wish-message')!.textContent).toBe(card.message);
      if (card.title) expect(w.querySelector('.fallback-wish-title')!.textContent).toBe(card.title);
    }
    expect(document.getElementById('start')!.hidden).toBe(true);
    expect(document.getElementById('scene')!.hidden).toBe(true);
  });

  it('creates #fallback when missing and is safe to call twice', () => {
    document.body.innerHTML = '';
    const cards = [
      { id: 2, message: 'hai' },
      { id: 1, title: 'Một', message: 'một' },
    ];
    showFallback({ cards });
    const el = showFallback({ cards });
    expect(document.querySelectorAll('#fallback')).toHaveLength(1);
    expect(el.querySelectorAll('[data-testid="fallback-wish"]')).toHaveLength(2);
    expect(el.querySelector('.fallback-wish-title')!.textContent).toBe('Một');
  });
});
