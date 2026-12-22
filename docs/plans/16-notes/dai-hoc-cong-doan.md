# Ghi chú implement – Track B3: Trường ĐH Công đoàn (`dai-hoc-cong-doan`)

> Opus, 2026-12-22. File: `src/scene/landmarks/dai-hoc-cong-doan.ts`, test `tests/unit/landmark-dai-hoc-cong-doan.spec.ts`.

## Số liệu

| Mục                                 | Giá trị                                                            |
| ----------------------------------- | ------------------------------------------------------------------ |
| Tam giác (high/mid), không biển tên | **697** / ngân sách 1 400 (biển tên +16 → 713)                     |
| Tam giác core (low)                 | **495** (71 % tổng; yêu cầu ≥ 60 %)                                |
| Draw call                           | 1 (`__harness.drawCalls = 1`)                                      |
| `checkLandmark`                     | `[]` trên cả 3 tier, có và không có biển tên                       |
| `baseHeight`                        | 2.05 (LIFT 1.5)                                                    |
| Điểm cao nhất                       | 6.75 m tính từ mặt đất (gờ mái cánh trái, đúng `LANDMARK_MAX_TOP`) |

## Ảnh chụp (harness §4.6, dev server cổng 5213)

| Ảnh                                                    | Tham số                                                           |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| `docs/screenshots/landmark-dai-hoc-cong-doan-app.png`  | mặc định, 430×739 (góc nhìn điện thoại)                           |
| `docs/screenshots/landmark-dai-hoc-cong-doan-low.png`  | `&tier=low`, 430×739                                              |
| `docs/screenshots/landmark-dai-hoc-cong-doan-day.png`  | `&daylight=1&view=photo&az=14&el=-4&dist=9&ty=4.3`, 900×640       |
| `docs/screenshots/landmark-dai-hoc-cong-doan-side.png` | `&view=photo&az=55&el=8&dist=11&ty=3.5`, 900×640 (đêm, nhìn chéo) |

Ảnh ghép `.pair.png` chỉ nằm trong `test-results/landmarks/` (không commit). Góc gợi ý của plan (`az=12&el=2&dist=10&ty=4.0`) nhìn hơi cao và xa; `el=-4, dist=9, ty=4.3` gần với ảnh gốc (chụp từ sân, ngước lên) hơn.

## Checklist đặc điểm nhận diện (đối chiếu `.pair.png`)

1. ✔ `yellow walls` – cả 4 khối tường vàng `#f2c84b`/`#f6d56a`; ban đêm vẫn ra màu vàng mù tạt nhờ `WALL_GLOW` (xem độ lệch 4).
2. ✔ `purple roof letters TRƯỜNG ĐẠI HỌC CÔNG ĐOÀN with diacritics` – chữ tím đặt trên khung đen trên mái khối giữa, đủ dấu (Ư, Ờ, Đ, Ạ, Ọ, Ô, À), đọc được ở cỡ 430 px.
3. ✔ `light-blue recessed entrance, three bays by three floors` – hiên lõm thật 0.4 m, tường xanh nhạt, 3 gian × 3 tầng (cửa đi, cửa sổ sau băng rôn, cửa sổ có lan can), có trần hiên.
4. ✔ `four salmon pillars` – 4 cột hồng `#e9a595` đứng ở mặt tiền, mỗi cột một dải băng dọc xanh như ảnh.
5. ✔ `blue banner across the entrance` – băng rôn xanh "CHÀO MỪNG" chữ vàng ngang hiên, hai logo tròn (trắng/vàng) ở hai đầu như ảnh.
6. ✔ `six dark-blue square windows on the top floor` – 6 cửa sổ vuông xanh đậm ở tầng trên khối giữa (2/6 sáng ban đêm). Ảnh gốc có **6** cửa sổ, plan ghi 5 (độ lệch 1).
7. ✔ `taller left wing with blue glass and a blue poster` – cánh trái cao 4.7 m so với 2.78 m của khối giữa, cửa kính xanh 3 × 6 với gờ ban công và vách đứng (ô cửa sâu như ảnh), pa-nô xanh có 5 vạch trắng ở góc dưới trái; tầng trệt có cửa chớp trắng và bảng tuyển sinh.
8. ✔ `red flag on the right` – cột cờ cao bên phải, cờ đỏ sao vàng vẽ hai mặt; thêm 3 cờ đuôi nheo đỏ dọc lối đi (detail).
9. ✔ `two round trees in front` – hai cây tán tròn (một khối lớn + hai khối nhỏ hai bên, phủ tuyết) ở chỗ giao cánh trái/khối giữa và trước góc phải hiên, đúng vị trí trong ảnh. Nằm trong `detail` theo plan.

## Chỗ làm khác công thức §8 và lý do

1. **6 cửa sổ tầng trên, không phải 5.** Đếm lại trên ảnh gốc (crop phóng to): 6 ô. Chuỗi `SIGNATURE[5]` đổi thành `'six dark-blue square windows on the top floor'`. Điều phối viên nên sửa dòng 6 của checklist §8 cho khớp.
2. **Tỉ lệ theo ảnh, không theo công thức.** Đo trên ảnh: khối giữa rộng/cao ≈ 1.28, hiên chiếm ≈ 54 % bề ngang, phần vàng bên trái hiên hẹp hơn bên phải. Nên:
   - khối giữa `x ∈ [-0.75, 2.75]`, cao 2.7 (plan: `[-1.2, 2.6]`, cao 2.6);
   - hiên `x ∈ [0, 1.95]`, cao 1.57 (plan: `[0, 2.4]`, 1.62); `PILLAR_XS = [0.075, 0.675, 1.275, 1.875]` (vẫn trong `[0, 2.4]` như test yêu cầu);
   - cánh trái `x ∈ [-3.55, -1.35]` (rộng hơn plan để bù phần khối giữa bị thu hẹp), cao 4.6 + gờ 0.1;
   - tháp thang `x ∈ [-1.35, -0.75]`, cao 3.9 (plan 3.4): trong ảnh tháp thang cao ≈ 1.42 lần khối giữa;
   - thêm một **khối lùi** `x ∈ [-0.75, 0.15]`, `z ∈ [-1, -0.3]`, cao 3.62, có 3 cửa sổ nhỏ: đó là mảng tường vàng trơn có cửa sổ nhỏ nhô lên sau dòng chữ mái trong ảnh. Thay cho "cửa sổ mặt hông cánh trái phía trên tháp thang" của plan (mặt hông đó bị tháp thang cao 3.9 che gần hết);
   - cánh phải `x ∈ [2.75, 3.55]`, cao 1.75 (plan 1.5).
     Hệ quả: hiên lệch trái hơn plan nên ở chính diện cây thông che nhiều hơn; vẫn thấy cột phải, băng rôn phần phải, chữ mái và hai cánh. Xoay lệch 10°–40° là thấy trọn hiên.
3. **Chữ mái to hơn:** `width 3.4, height 0.42`, tâm `x = 1.05`, `y = 3.06` (từ mặt ụ), `weight 800` + `stroke` cùng màu cho nét dày như chữ thật (font tải chỉ có 400/600 nên stroke mới là thứ làm dày nét). Plan: `3.4 × 0.3`. Chữ mái được vẽ **trước** băng rôn để chiếm riêng một kệ của canvas 1024×256 (kệ 1: chữ mái 1013×125 px; kệ 2: băng rôn + biển tên, cao tối đa 86 px → tổng 231/256 px, không tràn).
4. **`WALL_GLOW = 0.14`** trên tường vàng và gờ mái: với đèn bán cầu xanh của scene, vàng `#f2c84b` ban đêm ra màu ô-liu nâu, mất đặc điểm số 1. Glow nhẹ như đèn pha chiếu mặt tiền làm tường đọc ra vàng ấm. Nếu track A cân sáng chung thấy chói thì giảm hằng này, không ảnh hưởng gì khác.
5. **Cửa sổ sáng tầng trên `litRatio 0.25`** (plan 0.4) để đa số vẫn là ô xanh đậm (đặc điểm 6).
6. **Băng rôn** giữ chữ "CHÀO MỪNG" của plan (ảnh thật có 2 dòng chữ nhỏ, ở cỡ điện thoại không đọc được; chữ to đọc ra "băng rôn chào mừng" rõ hơn).
7. **Cây:** mỗi cây = thân + 1 blob 7 cạnh + 2 blob 5 cạnh hai bên (tán tròn, xum xuê như ảnh), bán kính 0.58 / 0.54. Cây phải đặt ở `x = 2.62` (ảnh ≈ 2.4) để không che cột hồng cuối cùng.
8. **Chi tiết thêm** (ngoài plan, trong core): gờ ngang ở mép trần hiên; 3 ô cửa tối cao hai bên hiên; cửa chớp trắng + bảng tuyển sinh tầng trệt cánh trái; gờ ban công và vách đứng cánh trái; cửa sổ + mái hiên xanh lá + cửa tầng trệt cánh phải. Trong `detail`: cờ đuôi nheo, cột đèn cầu.

## Test riêng (`tests/unit/landmark-dai-hoc-cong-doan.spec.ts`)

Template §4.5 + `baseHeight ≈ 2.05`; cánh trái (đỉnh core có `x < -1.8`) cao hơn thân khối giữa (đỉnh core có `0.3 < x < 2.4` và `z < 0.3`, tức bỏ chữ mái và khung đỡ đứng ở `z ≥ 0.38`) ít nhất 1.5 m (thực tế 1.92 m); `PILLAR_XS` dài 4, tăng dần, trong `[0, 2.4]`; `ROOF_TEXT` đúng chuỗi và đã NFC; `SIGNATURE` có 9 dòng.

`npm run check` xanh (20 file, 219 test). `npx tsc --noEmit`, `eslint`, `prettier --check` trên 2 file của track sạch.

## Kit

Không thấy bug. Hai lưu ý cho track A:

- `box(..., { glow })` áp glow cho cả mặt `top` (tuyết trên mái cũng phát sáng nhẹ theo). Ở 0.14 không thấy khác biệt; nếu cần tách thì kit có thể thêm `topGlow`.
- Kệ đầu tiên của canvas bắt đầu ở `shelfX = 16` (chừa ô trắng 12 px), nên một chữ rộng > 1004 px gọi đầu tiên sẽ xuống kệ `y = 16` thay vì `y = 0`. Không gây lỗi, chỉ phí 16 px chiều cao.
