import { CARD_COUNT, HANGING_CARD_COUNT } from '@/content';

/** Every user-visible string (Vietnamese) lives here (plan 00). */
export const STRINGS = {
  appTitle: 'Giáng sinh của Nguyệt',

  // ---- Music (plan 08) ----
  musicButton: 'Nhạc nền',
  musicOnTitle: 'Đang phát nhạc · chạm để tắt',
  musicOffTitle: 'Nhạc đang tắt · chạm để bật',

  // ---- Cards (plan 06) ----
  /** Small caption under the big number on the 3D card face. */
  cardFaceLabel: 'thiệp',
  cardClose: 'Đóng thiệp',
  cardPrev: 'Thiệp trước',
  cardNext: 'Thiệp sau',
  topCardClose: 'Yêu em ❤',
  starUnlockedToast: 'Ngôi sao đã sáng. Chạm vào ngôi sao ✨',
  progressDone: 'Chạm vào ngôi sao ✨',
  progressAllRead: `Đã đọc hết ${CARD_COUNT} thiệp ❤`,

  // ---- Gift boxes (plan 07) ----
  tearUp: 'Vuốt lên',
  tearDown: 'Vuốt xuống',
  tearLeft: 'Vuốt sang trái',
  tearRight: 'Vuốt sang phải',
  tearWrong: 'Thử vuốt theo mũi tên nhé',
  tearCancel: 'Để sau',
  boxDoubleTapHint: 'Chạm hai lần để mở hộp quà 🎁',
  allGiftsOpened: 'Em đã mở hết quà rồi. Giáng sinh vui vẻ ❤',
  revealClose: 'Đóng quà',
  revealAdultBadge: '18+',
  toyDragHint: 'Kéo để xoay',
  jumpscareAlt: 'Hình doạ ma',
  jumpscareAfterAlt: 'Hình dễ thương xin lỗi',
  ticketKicker: 'VÉ MỜI',
  ticketTour: 'BTS WORLD TOUR',
  ticketWhen: '(một ngày không xa)',
  ticketSeatLabel: 'Ghế',
  ticketSeat: 'Cạnh anh',
  ticketDateLabel: 'Ngày',
  ticketDate: 'Khi BTS tour lại, mình đi',
  ticketAdmitOne: 'Vé của em',
  ticketAdmitTwo: 'Vé của anh',
  ticketFlipHint: 'Chạm vé để lật',
  ticketBackTitle: 'Lời hứa',
  jungkookAlt: 'Jungkook phiên bản giấy',
  jungkookTapHint: 'Chạm vào thẻ thử xem · kéo để nghiêng',
  legendBadge: 'SSR',
  legendName: 'Jeon Jungkook',
  legendRarity: 'Huyền thoại · tỉ lệ rơi 0,01%',
  chickenAlt: 'Hộp chân gà sả tắc',
  voucherKicker: 'PHIẾU ĐỔI QUÀ',
  voucherItem: '1 hộp chân gà sả tắc',
  voucherTerms: 'Giao tận tay · Không thời hạn',
  voucherNo: 'Số 0001',
  voucherStamp: 'ĐÃ NHẬN',
  voucherTapHint: 'Chạm phiếu để đổi quà',

  // ---- First-visit hint (plan 03/05) ----
  dragHint: 'Kéo để xoay cây',

  // ---- Start screen & fallback (plan 10) ----
  startTitlePrefix: 'Giáng sinh của',
  // Number words must match CARD_COUNT (also hard-coded in index.html's static start screen).
  startSubtitle: 'Một cây thông, bảy tấm thiệp, năm hộp quà.',
  startButton: 'Chạm để mở 🎄',
  startLoadingAria: 'Đang tải',
  fallbackMessage:
    'Điện thoại này không mở được cây thông 3D. Em thử mở bằng Safari hoặc Chrome mới nhất nhé 🎄',
  fallbackListIntro: 'Bảy lời chúc trên cây thông, dành cho em:',
  // ---- WebGL context lost (iOS may drop the GPU context under memory pressure) ----
  contextLostMessage: 'Cây thông cần nghỉ một chút. Chạm để mở lại nhé 🎄',
  contextLostButton: 'Mở lại',
} as const;

/** Toast after closing a gift: "Còn 3 hộp quà nữa 🎁". */
export function remainingGiftsToast(remaining: number): string {
  const n = Math.max(1, Math.floor(remaining));
  return `Còn ${n} hộp quà nữa 🎁`;
}

/** Tear hint label for a swipe direction: "Vuốt lên" / "Vuốt sang trái" … */
export function tearLabel(dir: 'up' | 'down' | 'left' | 'right'): string {
  const map = {
    up: STRINGS.tearUp,
    down: STRINGS.tearDown,
    left: STRINGS.tearLeft,
    right: STRINGS.tearRight,
  } as const;
  return map[dir];
}

/** "THIỆP SỐ 3" — overlay header (uppercase via CSS is unreliable for Vietnamese diacritics). */
export function cardNumberLabel(id: number): string {
  return `THIỆP SỐ ${id}`;
}

/** "3 / 6" pager label under the card. */
export function cardPagerLabel(id: number, total: number): string {
  return `${id} / ${total}`;
}

/** Progress chip: "Đã mở 3/6 thiệp". */
export function progressLabel(viewed: number, total = HANGING_CARD_COUNT): string {
  return `Đã mở ${viewed}/${total} thiệp`;
}

/** Toast when the star is tapped too early: "Còn 4 thiệp nữa mới mở được thiệp này". */
export function remainingCardsToast(remaining: number): string {
  const n = Math.max(1, Math.floor(remaining));
  return `Còn ${n} thiệp nữa mới mở được thiệp này`;
}

/** Start screen loading line: "Đang tải… 42%". */
export function startLoadingLabel(percent: number): string {
  return `Đang tải… ${clampPercent(percent)}%`;
}

/** Button label after an early tap while assets are still loading: "Đang chuẩn bị… 73%". */
export function startPreparingLabel(percent: number): string {
  return `Đang chuẩn bị… ${clampPercent(percent)}%`;
}

/** Rounds to an integer percentage within 0..100 (NaN → 0). */
export function clampPercent(percent: number): number {
  return Number.isFinite(percent) ? Math.min(100, Math.max(0, Math.round(percent))) : 0;
}
