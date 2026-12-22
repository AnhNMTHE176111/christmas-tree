# Ghi chú implement – Thăng Long Capital (track B1, plan 16 §6)

> Opus, 2026-12-22. File: `src/scene/landmarks/thang-long-capital.ts`, test `tests/unit/landmark-thang-long-capital.spec.ts`.

## Số liệu

| Mục | Giá trị |
|-----|---------|
| Tam giác (tier high, không biển tên) | **1 332 / 1 900** (core 1 012, detail 320) |
| Tam giác có biển tên | 1 348 (core 1 028) |
| Tỉ lệ core | 0.76 (yêu cầu ≥ 0.75) |
| Draw call | 1; `checkLandmark` rỗng trên cả 3 tier; `__harness.problems = []` |
| Đỉnh cao nhất | 6.75 m (khối kỹ thuật trên cánh trái tháp A) |
| Đỉnh có `aGlow > 0` | ≥ 600 (test kiểm) |

## Góc chụp đã dùng

- App: mặc định harness, 430×739 → `docs/screenshots/landmark-thang-long-capital-app.png`.
- Low tier: `&tier=low`, 430×739 (chỉ xem, không commit).
- Đối chiếu ảnh gốc: `&daylight=1&view=photo&az=-12&el=-14&dist=9.5&ty=3.5`, 900×640 → `docs/screenshots/landmark-thang-long-capital-day.png`.
  Góc gợi ý trong plan (`el=-8&dist=9&ty=3.4`) gần như nhìn thẳng, không có hiệu ứng ngước lên như Street View; khi dò chi tiết đã dùng thêm `el=-22&dist=7.5&ty=3.6`.
- File `.pair.png` (có ảnh gốc) chỉ nằm trong `test-results/landmarks/`, không commit.

## Checklist đặc điểm nhận diện (đối chiếu `.pair.png`)

| # | Đặc điểm | Kết quả | Nhận xét |
|---|----------|---------|----------|
| 1 | two white towers flanking the centre | ✔ | Tháp A (x −3.35…−1.35) và tháp B (x ≈ 1.1…3.4) đứng ở hai cánh, tháp A to và gần hơn; giữa chỉ có khối đế. |
| 2 | dark balcony slot down the middle of each tower | ✔ | Khe giữa tối (`SLOT`) có cột cửa sổ + cột ban công; mỗi cánh có thêm dải ban công xám chạy suốt chiều cao như ảnh. |
| 3 | uneven notched crown | ✔ | Cánh trái 6.05 (+ khối kỹ thuật 6.2), cánh phải 5.8, khe 5.55; tháp B 5.85 / 5.6 / 5.35. |
| 4 | dark glass podium with white piers | ✔ | Khối đế kính `PODIUM` 3 hàng ô kính, 9 trụ trắng. |
| 5 | lit shop strip with red and green signs | ✔ | Dải cửa hàng sáng ấm; biển đỏ (quán cà phê) dưới cánh trái, biển đỏ-trên-xanh dưới cánh phải tháp A, biển đỏ nhỏ bên phải. |
| 6 | right tower set back and rotated | ✔ | `push(2.2, 0, −0.55, −28)`; thấy cả mặt trước có khe và mặt hông (dải ban công + 2 cột cửa sổ). |
| 7 | street trees and white globe-cluster lamps | ✔ | 5 cây có tuyết trên tán, 2 cột đèn xanh lá với 7 quả cầu trắng sáng; nhìn rõ ở ảnh app. |

## Chỗ làm khác công thức và lý do

1. **Mặt tiền mỗi cánh tháp** (thay cho lưới 3 × N cửa sổ): ảnh gốc cho thấy mỗi cánh là một dải trắng ngoài cùng có **một** cột cửa sổ, rồi một dải ban công lõm chạy suốt chiều cao, rồi vây trắng sát khe. Lưới 3 cột trông như cao ốc văn phòng nên đã đổi thành `wingFront()`: 1 cột cửa sổ + dải ban công (ô tối trên nền xám `RECESS #8b949d`, khe giữa các tầng đọc thành mép sàn sáng). Rẻ hơn công thức (~84 tam giác/cánh thay vì 126).
2. **Khe giữa**: 1 cột cửa sổ + 1 cột ban công (`slotFront()`) thay vì 2 cột ban công, đúng như ảnh (giữa có một cột cửa sổ trên tường trắng và một cột ban công).
3. **Mặt hông tháp B**: dải ban công + 2 cột cửa sổ thay vì lưới 4 cột, theo phần mặt hông thấy trong ảnh.
4. **Thêm** 2 cột cửa sổ ở mặt hông phải tháp A (mặt +X). Ảnh Street View không thấy mặt này nhưng điện thoại thấy nó khi cây xoay; phối cảnh trên cafeland cho thấy mặt hông có cửa sổ. Cũng giúp tỉ lệ core đạt ≥ 0.75.
5. **Biển hiệu dời ra cánh**: biển đỏ-xanh từ x ∈ [−1.25, −0.45] sang [−2.05, −1.4]; biển đỏ nhỏ từ [1.6, 2.2] sang [2.3, 2.9]. Lý do: §2.3 – vùng |x| < ~1.7 ở chân bị cây che khi nhìn chính diện; vị trí mới cũng khớp ảnh (biển đỏ-xanh nằm dưới cánh phải tháp A).
6. **Cột đèn** dời từ x = ±1.55 sang ±2.45 (cùng lý do cây che), quả cầu r 0.055 → 0.07 cho dễ thấy ở cỡ điện thoại.
7. **Cây**: công thức đặt tán ở z = 1.6–1.7 với r = 0.42 nên đỉnh tán ra ngoài `|z| ≤ 1.95`, và cây ở x = −3.3 ra ngoài `|x| ≤ 3.6` → `checkLandmark` báo lỗi. Đã đặt tại (−3.1, 1.45), (−1.75, 1.5), (0, 1.5), (1.75, 1.5), (3.05, 1.4). **Bug của công thức §6, không phải của kit.**
8. **Tháp B** dời `push` x từ 2.35 → 2.2 để hai tháp gần nhau hơn một chút như ảnh (góc trong ở x ≈ 1.08, vẫn > 1.0 theo test; góc xa ở x ≈ 3.39).

## Khác biệt còn lại so với ảnh (chấp nhận)

- Trong ảnh hai tháp gần nhau hơn nhiều; ở đây khoảng hở giữa giữ ≥ 2 m vì cây che vùng giữa (§2.3) và test yêu cầu không có gì cao ở |x| < 1.0.
- Ảnh chụp ban ngày, mùa hè với cây lá rộng xanh tươi; mô hình là cảnh đêm Giáng sinh, tán cây low-poly có tuyết.
- Khối đế giữa hai tháp trong ảnh thấp hơn và lùi sau (có lan can kính); ở đây giữ một khối đế liền vì phần giữa bị cây che.

## Kit

Không thấy bug trong `kit.ts`. Chỉ có lưu ý: `blob` 5 cạnh có đỉnh ở góc 0° (+Z) nên tán cây nhô ra đúng `r` theo +Z; công thức trong plan không tính phần này.
