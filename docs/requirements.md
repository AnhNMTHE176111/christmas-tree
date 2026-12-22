# Yêu cầu nghiệp vụ đã chốt (2026-12-21)

## 1. Thiệp trên cây (10 tấm)

| Mục | Quyết định |
|-----|-----------|
| Số lượng | 7 thiệp, đánh số 1 → 7 (đổi từ 10 ngày 2026-12-22 theo số ảnh thật; thiệp 7 ở đỉnh) |
| Nội dung mỗi thiệp | 1 ảnh + 1 đoạn lời chúc ngắn (2–3 câu) |
| Layout | 2 kiểu, chọn theo từng thiệp: `side` (ảnh trái, chữ phải) và `stack` (ảnh trên, chữ dưới) |
| Vị trí trên cây | Thiệp 1–9 xếp **ngẫu nhiên** quanh thân cây (random một lần, cố định theo seed để lần sau mở vẫn ở chỗ cũ). |
| Số thứ tự | Hiển thị rõ số trên mặt trước thiệp để người nhận follow 1 → 9 không bỏ sót |
| Thiệp số 10 | Đặt ở **đỉnh cây** (ngôi sao). Khóa cho tới khi đã mở đủ 9 thiệp còn lại. Khi đủ, ngôi sao phát sáng và cho phép mở. |
| Điều kiện mở | Thiệp 1–9 mở tự do, không bắt buộc đúng thứ tự. |
| Trạng thái đã xem | Lưu `localStorage` để biết đã mở bao nhiêu thiệp (phục vụ mở khóa thiệp 10). Thiệp 1–9 **được xem lại** thoải mái. |

## 2. Hộp quà dưới gốc cây (5 hộp)

| Mục | Quyết định |
|-----|-----------|
| Số lượng | 5 hộp, mỗi hộp chứa đúng 1 món |
| Danh sách quà | (a) Vật thể jumpscare · (b) Cặp vé concert BTS trong tương lai · (c) Vật 3D: dương vật giả · (d) Ca sĩ Jungkook (BTS) · (e) Lẩu ếch (đổi từ chân gà sả tắc, 2026-12-22) |
| Gán quà vào hộp | Ngẫu nhiên lần đầu tải trang, sau đó **cố định** (lưu `localStorage`). |
| Mở hộp | Double-tap vào hộp → camera zoom vào hộp, hộp phóng to giữa màn hình |
| Xé hộp | **3 lần vuốt**, mỗi lần theo **một hướng được chỉ dẫn** trên màn hình (mũi tên + chữ "Vuốt lên", v.v.). Vuốt đúng hướng → 1 mảng giấy gói bay ra. Sau lần 3 → nắp bật, quà hiện ra. |
| Mở lại | **Không.** Hộp đã mở sẽ ở trạng thái "đã mở" vĩnh viễn trên trình duyệt đó (`localStorage`). Hộp đã mở vẫn hiển thị dưới gốc cây nhưng dạng rỗng/đã xé, chạm vào chỉ hiện lại món quà, không xé lại. |
| Chi tiết từng món | Chủ dự án sẽ cung cấp sau (ảnh / mô tả / cách thể hiện). |

## 3. Trải nghiệm chung

| Mục | Quyết định |
|-----|-----------|
| Thiết bị mục tiêu | **iPhone 14 Pro Max, Safari.** Desktop chỉ cần chạy được. |
| Ngôn ngữ UI | Tiếng Việt hoàn toàn |
| Intro / mật khẩu | **Không** có màn intro kiểu "nhập tên/mật khẩu". Chỉ cần một màn tap-to-start tối giản để unlock audio + che loading. |
| Nút bấm | Tối giản. Mọi tương tác diễn ra trực tiếp trên vật thể 3D. Chỉ giữ: nút bật/tắt nhạc, nút đóng thiệp/quà. |
| Phong cách | Giống tham khảo Deco My Tree: cây particle phát sáng, rõ nét, mượt, "như game". Nền đêm tuyết. |
| Nhạc nền | 1 bài lặp lại, ưu tiên đoạn điệp khúc. Claude tự chọn (nhạc không bản quyền). |
| Deploy | GitHub Pages trên tài khoản của chủ dự án. Không cần link riêng tư. |
| Hạn | Implement ngay trong đêm 2026-12-21. |

## 4. Ngoài phạm vi (không làm)

- Trang admin, backend, database, analytics.
- Đa ngôn ngữ.
- Mật khẩu / link riêng tư.
- Đếm ngược, chụp màn hình, lắc điện thoại (có thể thêm sau nếu dư thời gian).

## 5. Lưu ý cần chủ dự án biết

- **GitHub Pages miễn phí yêu cầu repo public** (trừ khi tài khoản GitHub Pro). Ảnh cá nhân sẽ nằm công khai trong repo. Nếu không muốn, dùng Vercel/Cloudflare Pages với repo private, cũng miễn phí.
- Nhạc: Claude chỉ dùng nhạc không bản quyền. Nếu muốn bài cụ thể có bản quyền (ví dụ bài của BTS), chủ dự án tự đặt file vào `public/audio/` vì đây là trang dùng riêng tư.
- Ảnh/video của Jungkook: dùng cho mục đích cá nhân, chủ dự án tự cung cấp file.
- Jumpscare: cần cân nhắc độ "sốc" vì người nhận cầm điện thoại sát mặt. Đề xuất: hiệu ứng giật 1–2 giây kèm âm thanh vừa phải, sau đó chuyển sang hình dễ thương để "chuộc lỗi".
