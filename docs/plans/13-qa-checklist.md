# 13 · QA checklist (tay, trên máy thật) & hiệu năng

Chạy trên **iPhone 14 Pro Max, Safari**, qua link Pages, sau khi `?reset=1`.

## Lần đầu mở
- [ ] Màn start hiện ngay, có tuyết, thanh tiến độ chạy, nút bật.
- [ ] Tap → nhạc phát, intro camera mượt, cây xuất hiện đẹp, không nhảy khung.
- [ ] Hint "Kéo để xoay cây" hiện 1 lần.

## Tương tác cây
- [ ] Xoay 1 ngón mượt, có quán tính; không kéo trang, không bounce.
- [ ] Pinch zoom đúng giới hạn; không zoom trình duyệt.
- [ ] Idle 4 s → tự xoay chậm; chạm → dừng ngay.
- [ ] Xoay Dynamic Island không che nút nhạc; progress chip trên home indicator.

## Thiệp
- [ ] Số thiệp đọc được ở zoom mặc định.
- [ ] Tap thiệp đúng mục tiêu ≥ 9/10 lần thử; camera bay, panel mở, ảnh nét, chữ Việt đúng font.
- [ ] Layout side/stack đúng theo content; chữ dài scroll được.
- [ ] Vuốt trái/phải chuyển thiệp; đóng về đúng chỗ.
- [ ] Mở đủ 9 → ngôi sao sáng + rung + toast; thiệp 10 mở layout đặc biệt.
- [ ] Reload → mọi thứ giữ nguyên.

## Hộp quà
- [ ] Double-tap hộp vào luồng; hướng dẫn rõ; vuốt đúng → giấy bay đúng hướng; sai → lắc.
- [ ] Nắp bật + confetti + rung; reveal đúng món; jumpscare không quá sốc, có "đùa thôi".
- [ ] Mỗi reveal: `toy` xoay được, `bts-tickets` lật được, `jungkook` tim bay, `chicken-feet` đóng dấu.
- [ ] Đóng → về cây; hộp hiện trạng thái đã mở; reload không mở lại; tap đơn xem lại.
- [ ] Mở hết 5 → toast + confetti.

## Âm thanh
- [ ] Loop mượt; mute/unmute; chuyển app rồi quay lại nhạc tiếp tục; cắm tai nghe không lỗi.
- [ ] SFX không chói; jumpscare duck nhạc.

## Hiệu năng (Safari Web Inspector qua Mac nếu có, hoặc `__xmas.perf()` qua `?debug=1`)
- [ ] fps ≥ 58 idle, ≥ 50 khi xoay nhanh + tuyết + bloom.
- [ ] Không tăng bộ nhớ liên tục sau 5 phút (không leak texture/GSAP tween).
- [ ] Máy không nóng rõ rệt sau 5 phút.
- [ ] Tổng tải lần đầu ≤ 6 MB; thời gian tới màn start < 1 s, tới "nút bật" < 5 s trên 4G.

## Desktop (chỉ cần chạy được)
- [ ] Chrome/Edge: chuột kéo xoay, wheel zoom (map wheel → zoomBy), click thiệp, double-click hộp, swipe bằng kéo chuột nhanh.

## Trước khi gửi link
- [ ] Thay toàn bộ placeholder: 10 ảnh, 10 lời chúc, ảnh Jungkook, ảnh chân gà, `recipientName`, nhạc nếu muốn.
- [ ] Chạy `?reset=1` trên máy của người nhận không cần thiết (lần đầu tự sạch), nhưng **không** gửi link có `?debug=1`.
