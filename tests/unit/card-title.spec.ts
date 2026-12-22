import { describe, expect, it } from 'vitest';
import { foldLabel, shouldShowTitle } from '@/cards/card-title';
import { content } from '@/content';
import { cardNumberLabel } from '@/ui/strings';

describe('card title de-dup (plan 15 §1)', () => {
  it('folds case, spaces, punctuation and Vietnamese diacritics', () => {
    expect(foldLabel('THIỆP SỐ 3')).toBe('thiepso3');
    expect(foldLabel('  Thiệp   số 3. ')).toBe('thiepso3');
    expect(foldLabel('Đà Lạt')).toBe('dalat');
    expect(foldLabel('')).toBe('');
  });

  it('hides a missing or blank title', () => {
    expect(shouldShowTitle({ id: 1 })).toBe(false);
    expect(shouldShowTitle({ id: 1, title: '' })).toBe(false);
    expect(shouldShowTitle({ id: 1, title: '   ' })).toBe(false);
  });

  it('hides a title that only repeats the "THIỆP SỐ N" header', () => {
    for (const title of ['Thiệp số 3', 'THIỆP SỐ 3', 'thiep so 3', 'Thiệp số 3!', 'Thiệp 3', '3']) {
      expect(shouldShowTitle({ id: 3, title }), title).toBe(false);
    }
    expect(shouldShowTitle({ id: 10, title: cardNumberLabel(10) })).toBe(false);
  });

  it('shows real titles, including ones that mention another number', () => {
    expect(shouldShowTitle({ id: 3, title: 'Cõng em đi khắp nơi' })).toBe(true);
    expect(shouldShowTitle({ id: 3, title: 'Thiệp số 4' })).toBe(true);
    expect(shouldShowTitle({ id: 1, title: 'Thiệp số 10' })).toBe(true);
    expect(shouldShowTitle({ id: 7, title: 'Thiệp cuối cùng' })).toBe(true);
  });

  it('never shows a title equal to its own card number label in the content', () => {
    for (const card of content.cards) {
      if (foldLabel(card.title ?? '') === foldLabel(cardNumberLabel(card.id))) {
        expect(shouldShowTitle(card)).toBe(false);
      }
    }
  });
});
