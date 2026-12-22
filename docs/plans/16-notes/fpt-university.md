# Ghi chú implement – ĐH FPT Hòa Lạc (`fpt-university`, track B2)

> Opus, 2026-12-22. File: `src/scene/landmarks/fpt-university.ts`, `tests/unit/landmark-fpt-university.spec.ts`.
> Ảnh render: `docs/screenshots/landmark-fpt-university-app.png` (điện thoại 430×739, đêm), `docs/screenshots/landmark-fpt-university-day.png` (daylight, góc giống ảnh gốc).

## Số liệu

| Mục                                      | Giá trị                                          |
| ---------------------------------------- | ------------------------------------------------ |
| Tam giác (tier high/mid), không biển tên | 1 886                                            |
| Tam giác có biển tên (`'Đại học\nFPT'`)  | 1 902 / ngân sách 2 200                          |
| Core (tier low), có biển tên             | 1 430 (75 %)                                     |
| Draw call                                | 1                                                |
| `checkLandmark`                          | `[]` ở cả 3 tier                                 |
| Cao nhất tính từ mặt đồi                 | ≈ 2.53 m (7 tầng × 0.31 + cây mái), giới hạn 4.2 |
| `baseHeight`                             | 2.55 (`LIFT = 2.0`)                              |
| Seed / `plateX`                          | `0xf97` / `2.75`                                 |

Góc chụp đối chiếu đã dùng: `&daylight=1&view=photo&az=-3&el=10&dist=9.5&ty=3.9` (900×640). Gợi ý của plan (`dist=13, ty=4.0`) để công trình quá nhỏ trong khung; `dist=9.5` cho cỡ gần như ảnh gốc. Ngoài ra đã chụp thêm cận cảnh hai cánh (`dist=6.5`) và hai góc nghiêng `az=±55` để kiểm tra không có lỗ ở hông.

## Checklist đặc điểm nhận diện (đối chiếu `.pair.png`)

1. ✔ `white checkerboard of solid modules and dark voids, offset every floor` – mô-đun trắng nhô ra 0.14 m xen kẽ ô rỗng lõm, lệch một ô mỗi tầng; đọc rõ cả ở cỡ điện thoại.
2. ✔ `a small tree in the voids` – mỗi ô rỗng có một bụi cây xanh (2 tam giác) sau lan can ban công; bị bỏ trên tier low (detail) như §7 bước 4.
3. ✔ `stepped silhouette peaking at seven floors on the left` – dáng 4 → 5 → 6 → 7 (đỉnh, cột 6–11, lệch trái) → 6 → 5 → yên ngựa 4 → 5 → cánh phải 7, khớp đường mái trong ảnh.
4. ✔ `trees and railings on the roof terraces` – lan can xám dọc mép mọi bậc mái (core) và một cây nhỏ phủ tuyết mỗi hai cột (detail).
5. ✔ `glass entrance void at ground level` – sảnh kính hai tầng ở cột 8–10 dưới đỉnh, ba cột trắng mảnh, sảnh sáng ấm và mái đỏ bên trong như ảnh.
6. ✔ `right wing with an exposed zig-zag staircase` – hốc xám lõm ở mép trái khối 7 tầng bên phải, cầu thang trắng hai vế zig-zag từ mái tầng 5 lên mái tầng 7, dầm trắng trên đỉnh; khối phải có tầng 5–7 đua ra ở cột cuối như ảnh.
7. ✔ `orange FPT UNIVERSITY letters on a red-brick plaza` – chữ cam viền cam đậm đứng rời trên bệ xám, sân gạch là tấm dày 6 cm nên mép đỏ vẫn thấy khi nhìn từ dưới đồi.
8. ✔ `row of palm trees in front` – 6 cây cọ (thân mảnh, tán 6 lá rủ hai mặt) giữa chữ và toà nhà; nằm trong core nên còn trên tier low.

## Làm khác công thức §7 và lý do

- **24 cột × 0.30 m thay vì 18 cột × 0.40 m; tầng 0.31 m thay vì 0.44 m.** Ảnh gốc rộng khoảng 30 mô-đun và cao 7 tầng (tỉ lệ ≈ 4.3 : 1), mô-đun gần vuông. Công thức cũ cho tỉ lệ 2.3 : 1 (cao gấp đôi so với ảnh) và chỉ 18 ô mỗi hàng, nên bàn cờ thưa và dáng bậc thang bị dựng đứng. Bản mới rộng 7.2 m, cao 2.17 m (3.3 : 1): vẫn phóng cao một chút để nổi trên cây, mô-đun gần vuông như ảnh. `FPT_HEIGHTS` đo lại từ đường mái trong ảnh: `[4,4,5,5,6,6,7,7,7,7,7,7,6,6,5,5,4,5,5,5,7,7,7,7]`.
- **Cầu thang không phải "cột 13, thân 2 tầng".** Trong ảnh cầu thang nằm ở hốc lõm phía trên mái tầng 5, ngay bên trái khối 7 tầng, chỉ cao hai tầng. Dựng theo ảnh: `FPT_STAIR_COLUMN = 19`, thân cột vẫn là bàn cờ tới tầng 5, phía trên là hốc xám lõm (`z ≤ -0.22`) với hai vế thang zig-zag. Ảnh cho thấy một vế chéo xuống phải; vế thứ hai quay ngược để đúng mục "zig-zag" của checklist.
- **Thêm phần đua ra** (`FPT_BOTTOMS`: cột 23 bắt đầu từ tầng 4) vì ảnh thấy rõ các tầng trên của cánh phải nhô quá phần chân.
- **Sảnh rộng 3 cột** (8–10, tầng 0–1 = 6 ô) thay vì 2 cột (4 ô), theo bề ngang khoảng hở trong ảnh.
- **Màu:** `VOID #33403b`, `VOID_GLASS #46555c`, `PLANT #4a9152`, `BRICK #bf6f55`, `STAIR_BAY #a7aeb3`. Lấy mẫu từ ảnh: ô rỗng trung bình `#5e6f67`, sân `#bc8b75`. Bảng màu cũ cho ô rỗng gần đen tuyền và sân đỏ quá gắt so với ảnh.
- **Sân gạch là `box` dày 0.06 m** (không phải `quad` ở y = 0.03): camera điện thoại nằm thấp hơn mặt đồi nên `quad` phẳng không thấy được.
- **Chữ** rộng 2.3 m, cao 0.4 m, `resolution: 380` (plan: 2.4 × 0.34 @ 400) để chữ to hơn mà tấm canvas vẫn còn chỗ cho biển tên (chữ 874×152 px, biển tên xuống kệ thứ hai ở y = 156, hết ở 242 ≤ 256).
- **Cây cọ thuộc core, không thuộc `detail`.** §7 bước 10 đặt cọ trong `detail`, nhưng §4.1 yêu cầu mọi đặc điểm trong checklist nằm ngoài `detail`. Chọn theo §4.1 cho cọ (rẻ: 6 × 32 tam giác). Cây trong ô rỗng và cây mái vẫn là `detail` như §7 bước 4 và 6. Trên tier low, mục 4 chỉ còn lan can, còn mục 2 thì mất hẳn. Điều phối viên có thể chọn lại nếu muốn tuân §4.1 tuyệt đối.
- **Cọ có tán 6 lá rủ hai mặt** thay cho nón ngược (nón ngược nhìn từ dưới giống cái phễu). Thêm 3 cây tán tròn phủ tuyết trước cánh phải (detail) như hàng cây trong ảnh.

## Unit test (khác §7)

- `FPT_HEIGHTS.length === 24` (không phải 18), `max === 7`, tổng bề ngang 7.2 m. Kiểm thêm: đỉnh 7 tầng nằm bên trái tâm, cánh phải cao 7 tầng, có yên ngựa thấp hơn 6 tầng.
- Kiểm `fptCells()`: không giao nhau, đúng tính chẵn lẻ, không ô nào trong sảnh, dưới `FPT_BOTTOMS` hay trên `FPT_HEIGHTS`, tổng = Σ(H − B) − ô sảnh.
- Đỉnh core từng cột lấy theo **tam giác cắt qua đường tâm cột**, không theo đỉnh nằm trong dải x: mô-đun và khối lõi có đỉnh đúng ở biên cột, nên lọc theo dải x sẽ bỏ sót chúng. Bỏ qua cột cầu thang (dầm trên đỉnh cao tới tầng 7).

## Kit

Không thấy lỗi trong `kit.ts`. Một lưu ý cho track A: `text()` bắt đầu kệ ở `shelfX = 16`, nên chữ rộng hơn khoảng 1 000 px sẽ đẩy biển tên xuống kệ hai. Công trình nào có chữ cao hơn khoảng 166 px sẽ làm biển tên tràn và bị vẽ thành tấm phẳng (kit có `console.warn`).
