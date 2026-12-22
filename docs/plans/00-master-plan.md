# 00 · Master plan

> Đọc file này trước. Nó nói **làm gì, theo thứ tự nào, và khi nào được coi là xong**. Chi tiết từng phần nằm ở các file 01–13.

## Mục tiêu một câu

Một trang web tĩnh, mở trên iPhone 14 Pro Max / Safari, hiện cây thông 3D lấp lánh có 10 thiệp và 5 hộp quà; người nhận xoay, zoom, chạm thiệp để đọc lời chúc, double-tap hộp quà rồi vuốt 3 lần để xé và nhận quà; có nhạc nền; chạy 60 fps.

## Danh sách plan

| # | File | Phần | Phụ thuộc |
|---|------|------|-----------|
| 01 | `01-project-setup.md` | Vite + TS + Three + lint + cấu trúc | – |
| 02 | `02-content-and-assets.md` | Schema `content.ts`, placeholder ảnh/lời chúc/quà, nhạc | 01 |
| 03 | `03-visual-design.md` | Màu, font, token, component UI, motion | – |
| 04 | `04-scene-tree.md` | Cây particle, đèn, ngôi sao, tuyết, nền, bloom | 01, 03 |
| 05 | `05-camera-and-gestures.md` | Camera rig, drag xoay, pinch zoom, tap/double-tap, swipe | 04 |
| 06 | `06-cards.md` | Thiệp 3D trên cây, overlay thiệp, mở khóa thiệp 10 | 02, 04, 05 |
| 07 | `07-gift-boxes.md` | Hộp quà 3D, luồng xé 3 lần, reveal 5 món | 02, 04, 05 |
| 08 | `08-audio.md` | BGM loop, SFX, unlock iOS, nút bật/tắt | 01 |
| 09 | `09-state-persistence.md` | localStorage, migration, debug reset | 01 |
| 10 | `10-loading-and-start.md` | Preload, progress, tap-to-start, fallback no-WebGL | 03, 08 |
| 11 | `11-testing.md` | Vitest unit, Playwright e2e, debug API `window.__xmas` | tất cả |
| 12 | `12-deploy.md` | GitHub Actions → GitHub Pages | 01 |
| 13 | `13-qa-checklist.md` | Checklist tay trên máy thật + hiệu năng | tất cả |
| 16 | `16-background-landmarks.md` | Vòng nền quanh cây: biển LED "Merry Christmas" + 5 công trình kỷ niệm (6 track song song) | 04, 05, 11, 14 |

## Thứ tự milestone (Opus làm theo đúng thứ tự này)

| M | Nội dung | Plan | Kết quả nhìn thấy được |
|---|----------|------|------------------------|
| M0 | Setup dự án local (chưa tạo repo GitHub, chưa deploy; plan 12 để sau) | 01 | `npm run dev` chạy |
| M1 | Scene tĩnh: nền, cây particle, đèn, ngôi sao, tuyết, bloom | 03, 04 | Cây đẹp, tự xoay |
| M2 | Gesture: xoay, pinch, tap raycast, double-tap, swipe classifier | 05 | Xoay/zoom mượt trên máy thật |
| M3 | Content + state + thiệp 3D + overlay thiệp + mở khóa thiệp 10 | 02, 06, 09 | Đọc được 10 thiệp đúng luồng |
| M4 | Hộp quà + xé 3 lần + 5 màn reveal | 07 | Mở được cả 5 quà, không mở lại |
| M5 | Audio + loading/start screen | 08, 10 | Có nhạc, không màn trắng |
| M6 | Test đầy đủ (unit + e2e) xanh, QA checklist | 11, 13 | CI xanh |
| M7 | Polish: hiệu năng, hiệu ứng, chi tiết nhỏ | 03, 04 | 60 fps trên iPhone |

Sau mỗi milestone: chạy `npm run check` (typecheck + lint + unit) và `npm run e2e` (từ M2 trở đi), commit local. **Giai đoạn này làm local trước; repo GitHub và deploy (plan 12) làm sau khi chủ dự án yêu cầu.**

## Definition of Done toàn dự án

- [ ] Tất cả Acceptance criteria trong 01–12 đạt.
- [ ] `npm run check` và `npm run e2e` xanh local và trên CI.
- [ ] Mở link Pages trên iPhone 14 Pro Max Safari: load < 5 s trên 4G, không màn trắng, xoay/zoom mượt, nhạc chạy sau tap đầu.
- [ ] 10 thiệp mở đúng luồng, thiệp 10 chỉ mở sau 9 thiệp, trạng thái giữ khi reload.
- [ ] 5 hộp quà mở được đúng 1 lần, reload không mở lại, mỗi món có màn reveal riêng.
- [ ] Không console error trong luồng bình thường.
- [ ] `src/content.ts` là chỗ **duy nhất** cần sửa để thay ảnh/lời chúc/quà.

## Quy ước chung

- TypeScript strict. Không `any` trừ khi có comment lý do.
- Mỗi module một trách nhiệm, export rõ ràng; không biến global ngoài `window.__xmas` (chỉ khi debug).
- Tên file kebab-case, tên class PascalCase, hằng số UPPER_SNAKE.
- Mọi số "ma thuật" về hình học, màu, thời gian animation đặt trong `src/config.ts`.
- Không dùng `setTimeout` để đồng bộ animation; dùng GSAP timeline hoặc promise từ GSAP.
- Mọi text hiển thị cho người dùng đặt trong `src/ui/strings.ts` (tiếng Việt).

## Khi gặp vấn đề

1. Kiểm tra lại plan tương ứng, mục "Rủi ro & phương án dự phòng".
2. Chọn phương án nhỏ nhất vẫn đạt acceptance criteria.
3. Ghi lại ở mục "Ghi chú implement" cuối plan đó: vấn đề, phương án chọn, lý do.

## Ghi chú review sau M1–M2 (Fable, 2026-12-22)
Scene đã đạt dáng tham khảo. Để dành cho **M7 polish**:
- Mặt đất/sương phía dưới hơi sáng và xanh nhạt, làm mất cảm giác đêm; hạ sáng ground và fog gần camera, thêm bóng ấm dưới gốc.
- Ngôi sao còn phẳng, thiếu glow ở trạng thái locked; khi unlocked cần halo rõ hơn.
- Khung hình: cây chiếm gần hết chiều cao. Khi vào M4 phải chỉnh camera mặc định (pitch cao hơn một chút, distance lớn hơn) để thấy đủ 5 hộp quà dưới gốc và chừa chỗ cho progress chip.
- Tuyết gần camera hơi to; giảm size lớp parallax.

## Ghi chú review sau M3 (Fable, 2026-12-22)
Thiệp đọc rõ số, treo đẹp. Để dành cho **M7 polish**:
- Thiệp ở mặt sau cây hiện thành hình chữ nhật tối xuyên qua tán lá, nhìn xấu. Cần ẩn hẳn (opacity → 0 theo góc với camera) hoặc để lá che hoàn toàn, không để lộ mảng tối.
- Dải núi phía sau trông như mặt phẳng xanh nhạt cắt ngang; cần tối hơn, thấp hơn, nhiều lớp mờ dần vào sương.
- Nền đất và sương dưới vẫn sáng (đã ghi ở M1–M2).
- Khi mở thiệp 10, ngôi sao quá sáng làm loá (Opus đã ghi nhận).
