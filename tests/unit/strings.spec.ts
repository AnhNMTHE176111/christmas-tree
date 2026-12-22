import { describe, expect, it } from 'vitest';
import {
  cardNumberLabel,
  cardPagerLabel,
  progressLabel,
  remainingCardsToast,
  STRINGS,
} from '@/ui/strings';

describe('strings', () => {
  it('has no empty strings', () => {
    for (const [key, value] of Object.entries(STRINGS)) {
      expect(value.trim(), key).not.toBe('');
    }
  });

  it('formats the remaining-cards toast', () => {
    expect(remainingCardsToast(9)).toBe('Còn 9 thiệp nữa mới mở được thiệp này');
    expect(remainingCardsToast(1)).toBe('Còn 1 thiệp nữa mới mở được thiệp này');
    // Never says "Còn 0" (the toast is only shown while locked).
    expect(remainingCardsToast(0)).toContain('Còn 1 thiệp');
  });

  it('formats progress, pager and number labels', () => {
    expect(progressLabel(3)).toBe('Đã mở 3/9 thiệp');
    expect(progressLabel(9)).toBe('Đã mở 9/9 thiệp');
    expect(cardPagerLabel(4, 9)).toBe('4 / 9');
    expect(cardNumberLabel(3)).toBe('THIỆP SỐ 3');
  });

  it('keeps the agreed key phrases', () => {
    expect(STRINGS.starUnlockedToast).toContain('Ngôi sao');
    expect(STRINGS.topCardClose).toContain('Yêu em');
    expect(STRINGS.dragHint).toBe('Kéo để xoay cây');
  });
});
