# 10 · Loading & start screen & fallback

## Mục tiêu
Không màn hình trắng; preload asset có tiến độ; một tap để vào (unlock audio); thiết bị không WebGL có thông báo tử tế.

## Luồng
1. HTML tải → CSS inline tối thiểu cho `#start` (nền `--bg-mid`, tuyết CSS 40 hạt bằng `box-shadow` animation, logo chữ, thanh tiến độ). Không chờ JS để thấy màn này.
2. JS: kiểm `WebGL2`/`WebGL` khả dụng (tạo canvas thử). Không có → hiện `#fallback`: "Điện thoại này không mở được cây thông 3D. Em thử mở bằng Safari hoặc Chrome mới nhất nhé 🎄" + vẫn hiện danh sách 10 lời chúc dạng text đơn giản (để không mất nội dung).
3. Preload song song (`src/loader.ts`):
   - 10 ảnh thiệp + 4 ảnh quà (`Image.decode()`),
   - fonts (`document.fonts.load('700 1em "Dancing Script"')`, Be Vietnam Pro),
   - BGM (Howler `onload`),
   - Khởi tạo scene (tạo texture, geometry) chạy trong `requestIdleCallback`/chunk nhỏ để không khoá UI.
   - Tiến độ = trung bình có trọng số (ảnh 50%, scene 30%, audio 20%). Cập nhật thanh và số %.
   - Timeout mỗi asset 10 s → coi như xong (không chặn), log warn.
4. Khi ≥ 100%: nút "Chạm để mở 🎄" từ disabled → enabled với pulse. Nếu người dùng tap sớm khi chưa xong → nút hiện "Đang chuẩn bị… 73%" rồi tự vào khi xong (tap đã unlock audio).
5. Tap → `audio.unlock()` → `#start` fade out 500 ms + scale 1.05 → camera intro: từ distance 12, pitch .4 bay về default trong 2 s `power3.out` → bật auto-rotate, hint lần đầu.

## Start screen nội dung (strings.ts)
- Tiêu đề: "Giáng sinh của {recipientName}" (Dancing Script 44px).
- Phụ đề: "Một cây thông, mười tấm thiệp, năm hộp quà."
- Nút: "Chạm để mở 🎄".
- Credit nhạc ở đáy.

## Acceptance criteria
- [ ] Màn start hiện < 300 ms sau khi HTML tải (không phụ thuộc bundle JS).
- [ ] Thanh tiến độ chạy tới 100%, nút bật, tap vào có nhạc và intro camera.
- [ ] Mạng 3G giả lập (Chrome devtools): không màn trắng, vẫn vào được < 15 s.
- [ ] Tắt WebGL (Chrome flag) → fallback text hiển thị đủ 10 lời chúc.
- [ ] e2e: start screen → tap → canvas hiển thị, `__xmas.ready === true`.
