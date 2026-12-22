/** Every user-visible string (Vietnamese) lives here (plan 00). */
export const STRINGS = {
  appTitle: 'Giáng sinh của em',
  webglFallback:
    'Thiết bị của em chưa hiển thị được cây thông 3D. Em thử mở bằng Safari hoặc Chrome mới nhất nhé 🎄',
  // TODO(M5): start screen strings (plan 10)

  // ---- Cards (plan 06) ----
  /** Small caption under the big number on the 3D card face. */
  cardFaceLabel: 'thiệp',
  cardClose: 'Đóng thiệp',
  cardPrev: 'Thiệp trước',
  cardNext: 'Thiệp sau',
  topCardClose: 'Yêu em ❤',
  starUnlockedToast: 'Ngôi sao đã sáng. Chạm vào ngôi sao ✨',
  progressDone: 'Chạm vào ngôi sao ✨',
  progressAllRead: 'Đã đọc hết 10 thiệp ❤',

  // ---- First-visit hint (plan 03/05) ----
  dragHint: 'Kéo để xoay cây',
} as const;

/** "THIỆP SỐ 3" — overlay header (uppercase via CSS is unreliable for Vietnamese diacritics). */
export function cardNumberLabel(id: number): string {
  return `THIỆP SỐ ${id}`;
}

/** "3 / 9" pager label under the card. */
export function cardPagerLabel(id: number, total: number): string {
  return `${id} / ${total}`;
}

/** Progress chip: "Đã mở 3/9 thiệp". */
export function progressLabel(viewed: number, total = 9): string {
  return `Đã mở ${viewed}/${total} thiệp`;
}

/** Toast when the star is tapped too early: "Còn 4 thiệp nữa mới mở được thiệp này". */
export function remainingCardsToast(remaining: number): string {
  const n = Math.max(1, Math.floor(remaining));
  return `Còn ${n} thiệp nữa mới mở được thiệp này`;
}
