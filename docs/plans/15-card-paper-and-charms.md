# 15 · Thiệp: bỏ tiêu đề trùng, giấy kẻ dòng viết tay, charm trang trí

> Phản hồi của chủ dự án (2026-12-22) sau khi xem bản local.

## 1. Bỏ tiêu đề trùng
- Header nhỏ "THIỆP SỐ N" giữ nguyên. Tiêu đề lớn (`card.title`) chỉ hiện khi có và **khác** nhãn số (so sánh không phân biệt hoa thường, bỏ khoảng trắng). Nếu trùng hoặc rỗng thì ẩn.
- Unit test cho hàm `shouldShowTitle(card)`.

## 2. Giấy kẻ dòng, chữ viết tay
- Vùng lời chúc trông như giấy viết thư: các dòng kẻ ngang **chấm** (dotted, màu nâu nhạt alpha ~.35) cách đều, chữ nằm đúng trên dòng (baseline khớp dòng kẻ, căn bằng `line-height` = khoảng cách dòng, `background-position` tính theo đó). Kẻ thêm 1–2 dòng trống cuối như giấy thật.
- Font viết tay **có hỗ trợ tiếng Việt đầy đủ dấu**, self-host qua `@fontsource/*` (không thêm `<link>` Google Fonts). Ứng viên theo thứ tự: Patrick Hand, Pangolin, Mali, Sriracha, Itim. Chọn font nhìn "viết tay bút bi" đẹp nhất mà dấu tiếng Việt hiển thị đúng (kiểm bằng ảnh chụp với các chữ "Nguyệt, thương, cõng, những, ấy").
- Màu mực xanh đậm hoặc nâu mực; cỡ chữ đủ đọc trên iPhone (≥ 19px).
- Tiêu đề lớn có thể giữ Dancing Script.
- Font được preload ở màn loading (thêm vào danh sách font của `src/loader.ts`), tránh nhảy font khi mở thiệp.

## 3. Charm trang trí trên mỗi thiệp
- Mỗi thiệp có 2–3 charm nhỏ kiểu móc khoá / sticker: vòng kim loại vàng + dây xích ngắn + mặt charm, treo ở mép panel hoặc dán ở góc ảnh, xoay nhẹ, đung đưa chậm bằng CSS (tắt khi `prefers-reduced-motion`).
- Bộ charm (SVG inline tự vẽ, hoặc emoji Apple cho iPhone nếu nhìn đẹp hơn; SVG ưu tiên để đồng nhất trên mọi máy): gấu bông, cây thông nhỏ, logo BTS (hai hình thang dạng cánh cửa, vẽ đơn giản), trái tim tím "borahae", micro, bông tuyết, kẹo gậy, chuông, ngôi sao, bánh gừng, găng tay len. Không vẽ nhân vật có bản quyền (BT21…).
- Cấu hình charm theo thiệp ở `src/cards/card-charms.ts` (map id → danh sách charm + vị trí), có mặc định xoay vòng để thiệp nào cũng có. Chủ dự án sửa file này nếu muốn đổi.
- Charm không che chữ và không che mặt người trong ảnh (đặt ở góc/mép), không chặn nút ✕ ‹ ›.
- Thiệp cuối (đỉnh cây) có bộ charm riêng nổi bật hơn.

## Acceptance criteria
- [ ] Không còn tiêu đề trùng ở mọi thiệp.
- [ ] Lời chúc nằm trên dòng kẻ chấm, chữ viết tay đọc rõ, dấu tiếng Việt đúng.
- [ ] Mỗi thiệp có charm đẹp, không che nội dung, đung đưa nhẹ.
- [ ] Layout `side` và `stack` đều đẹp ở 430×932 và 375×667; nội dung dài vẫn cuộn được và dòng kẻ cuộn theo chữ.
- [ ] e2e thiệp hiện có vẫn xanh.
