import { describe, expect, it } from 'vitest';
import {
  cardNumberLabel,
  cardPagerLabel,
  progressLabel,
  remainingCardsToast,
  remainingGiftsToast,
  STRINGS,
  tearLabel,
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
    expect(progressLabel(3)).toBe('Đã mở 3/6 thiệp');
    expect(progressLabel(6)).toBe('Đã mở 6/6 thiệp');
    expect(cardPagerLabel(4, 9)).toBe('4 / 9');
    expect(cardNumberLabel(3)).toBe('THIỆP SỐ 3');
  });

  it('keeps the agreed key phrases', () => {
    expect(STRINGS.starUnlockedToast).toContain('Ngôi sao');
    expect(STRINGS.topCardClose).toContain('Yêu em');
    expect(STRINGS.dragHint).toBe('Kéo để xoay cây');
  });

  it('formats gift strings', () => {
    expect(remainingGiftsToast(3)).toBe('Còn 3 hộp quà nữa 🎁');
    expect(remainingGiftsToast(0)).toContain('Còn 1 hộp');
    expect(tearLabel('up')).toBe('Vuốt lên');
    expect(tearLabel('down')).toBe('Vuốt xuống');
    expect(tearLabel('left')).toBe('Vuốt sang trái');
    expect(tearLabel('right')).toBe('Vuốt sang phải');
    expect(STRINGS.tearWrong).toBe('Thử vuốt theo mũi tên nhé');
    expect(STRINGS.allGiftsOpened).toBe('Em đã mở hết quà rồi. Giáng sinh vui vẻ ❤');
  });
});
