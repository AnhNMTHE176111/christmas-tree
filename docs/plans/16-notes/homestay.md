# Ghi chú implement – Căn phòng homestay (`homestay`, track C2, plan 16 §10)

Người làm: Opus, 2026-12-22. File: `src/scene/landmarks/homestay.ts`, `tests/unit/landmark-homestay.spec.ts`.

## Số liệu

| Mục | Giá trị |
|-----|---------|
| Tam giác (tier high/mid, không biển tên) | **800** / ngân sách 1 200 |
| Tam giác có biển tên | 816 |
| Core (tier low) | 743 (≈ 93 %, yêu cầu ≥ 70 %) |
| Draw call | 1 |
| `checkLandmark` | `[]` trên cả 3 tier |
| `baseHeight` | 2.95 (LIFT 2.4) |
| Đỉnh cao nhất | 2.95 + 2.7 = 5.65 m (mũ tuyết trên tường) |

## Góc chụp đã dùng (harness §4.6, cổng 5215)

- App: mặc định của harness (430×739, camera cách 18.8 m) → `docs/screenshots/landmark-homestay-app.png`.
- Low tier: `&tier=low`.
- So ảnh: `&daylight=1&view=photo&az=0&el=6&dist=8&ty=4.3` (900×640) → `docs/screenshots/landmark-homestay-day.png`. Góc gợi ý của plan dùng được luôn, không phải chỉnh.
- Kiểm thêm: góc ban đêm `&view=photo&az=0&el=6&dist=8&ty=4.3`, và hai góc lệch `az=±35` (khi vòng nền xoay, vật thể được nhìn xiên).

Đã lặp 4 vòng dựng → chụp → so ảnh. Vòng 1: mảng tường ngoài tối 2.7 m bên trái che hốc tắm, sàn vô hình từ góc điện thoại, giường nhỏ và bị khăn che kín mặt trước. Vòng 2: mở mặt trước hốc tắm, thêm tấm sàn dày, giường to hơn. Vòng 3: khăn len thành một dải liền, bình hoa thành dáng bình, dời đèn phải. Vòng 4: chụm bó cỏ lau sang trái để đèn tường phải không bị che khi nhìn từ điện thoại.

## Checklist đặc điểm nhận diện (đối chiếu `homestay-day.pair.png` và `homestay-app.png`)

1. ✔ `burnt-orange walls`: mặt trong hai tường `#b5532e`, tự phát sáng nhẹ (`glow 0.22`) nên ban đêm vẫn ra cam ấm. Màu ban ngày khớp ảnh.
2. ✔ `dark ceiling cove with a warm LED strip`: gờ tối, trên gờ là dải LED vàng ấm, trên cùng là mép trần có mặt dưới phát sáng. Từ điện thoại nhìn thấy rõ như một dải sáng chạy dọc đỉnh hai tường.
3. ✔ `white bed with an orange knit throw`: giường trắng to, bệ đen; khăn len cam vắt chéo, rủ xuống hông trái và nửa phải cuối giường, có 3 gân đan.
4. ✔ `white pillows and patterned cushions`: hai gối trắng vát mép, hai gối tựa kem có mảng cam, đen và sọc xanh xám như ảnh.
5. ✔ `black headboard with a ledge`: tấm đầu giường đen chạy hết tường, kệ trên đầu, hai tủ đầu giường treo có đèn hắt dưới gầm.
6. ✔ `two round wall sconces`: đĩa tối, quầng sáng vàng, vũng sáng cam trên tường. Đèn trái nhỏ hơn và thấp hơn, đèn phải to hơn, giống ảnh.
7. ✔ `abstract art above the bed`: khung đen, nền kem, các mảng đen và cam đất (góc phần tư, thanh dọc, nửa tròn, chấm). Tranh lệch trái tâm giường như ảnh.
8. ✔ `black arched doorway on the left wall`: vòm 8 đoạn, viền đen nổi và má vòm đen. Máy lạnh treo ngay góc trên vòm như ảnh.
9. ✔ `glowing glass-block window and white bathtub behind the arch`: lưới gạch kính 7×5 phát sáng, có thanh khung đen và ô kính mờ phía trên. Bồn tắm trắng nằm sát tường kính. Thấy được qua vòm và qua mặt cắt phía trước hốc.
10. ✔ `pampas grass in a white vase`: bình xanh trắng có eo, 7 cọng cỏ lau với bông màu be, ở phía trước bên phải phòng.
11. ✔ `charcoal floor`: tấm sàn xám than dày 0.08. Từ góc điện thoại thấy được mép sàn, từ góc cao thấy cả mặt sàn.

## Chỗ làm khác công thức §10 và lý do

1. **Sàn là tấm dày 0.08 m**, không phải mặt phẳng ở y = 0.02. Camera điện thoại đặt gần ngang mặt đồi (2.88 m so với 2.95 m), nên mặt sàn phẳng gần như không thấy. Mép sàn màu xám than làm sàn hiện ra và trông đúng kiểu sa bàn. Nội thất dựng trong khung con nâng thêm 0.08 m.
2. **Đường vát sàn** đổi từ `(3.6, 1.5)–(2.04, 2.6)` thành `(3.6, 1.8)–(2.4, 2.6)` để giường dài 2.15 m vẫn nằm trên sàn. Cả 5 đỉnh sàn vẫn thoả `insideLandmarkPad` (unit test có kiểm).
3. **Cửa vòm dời ra phía trước**: `w ∈ [1.2, 2.4]` thay vì `[0.75, 1.95]`. Đỉnh vòm ở 2.08 (chân vòm cao 1.48). Ảnh cho thấy vòm nằm ở đầu gần người xem của tường trái. Dời ra trước cũng giúp nhìn thẳng thấy được tường gạch kính qua vòm.
4. **Hốc tắm nông hơn và mở mặt trước**:
   - Kích thước: sâu 0.8 (`u ∈ [-0.8, 0]`, plan là 1.1), rộng `w ∈ [0.45, 2.5]`. Nếu sâu 1.1 thì góc sau của hốc vượt `z = -1.95`. Khi nhìn thẳng, tầm nhìn qua vòm cũng sẽ rơi vào tường bên chứ không vào tường kính.
   - Mặt trước: tường bên phía người xem chỉ cao 0.62 m, thành một lan can thấp có mũ tuyết, cắt kiểu nhà búp bê giống phòng ngủ. Làm vậy vì một mảng tường ngoài tối cao 2.7 m chắn mất hốc tắm.
   - Gạch kính: lưới 7×5, cộng thêm khung đen và ô kính mờ phía trên như ảnh.
5. **Khe trần**:
   - Thứ tự từ dưới lên khớp ảnh: tường cam → gờ tối (y 2.30–2.45, nhô 0.08) → dải LED trên tường (y 2.45–2.62, `glow 1.4`) → mép trần sâu 0.42 m. Mép trần có mặt dưới phát sáng (`glow 1.1`), cạnh tối, mặt trên phủ tuyết.
   - Plan đặt dải LED dưới khối trần. Ảnh cho thấy ánh sáng nằm *trên* gờ tối, trên trần.
   - `WALL_WASH` dùng làm vũng sáng quanh đèn tường thay cho dải tường hắt sáng.
6. **Vị trí nội thất đo lại theo ảnh**, ước lượng phối cảnh với góc phòng ở giữa ảnh:
   - giường `u ∈ [0.9, 2.9]`, đuôi giường ở `w = 2.25`;
   - đèn tường `u = 0.48` và `u = 3.05`;
   - tranh `u ∈ [1.1, 1.7]`, lệch trái tâm giường;
   - đầu giường đen chạy hết tường (ảnh: từ góc phòng tới trụ bên phải), không phải 0.7–3.6;
   - thêm hai tủ đầu giường treo có đèn hắt dưới gầm.
7. **Bình và cỏ lau nằm trong core, không trong `detail`**. §10 mục 11 xếp chúng vào `detail`, nhưng §4.1 yêu cầu mọi đặc điểm có trong checklist phải nằm ngoài `detail`, và cỏ lau là mục 10 của checklist. Ở đây theo §4.1.
   - Cỏ lau vẽ trong khung yaw 0 để các bản lá luôn quay về phía cây và camera.
   - Bình dời tới `(u, w) = (3.35, 1.72)`, bó cỏ chụm sang trái để không che đèn tường phải khi nhìn từ điện thoại.
   - Chi tiết bỏ trên tier low: máy lạnh, đèn lông vũ, khung ảnh, tượng chim, cuốn sách "HOMES".
8. **Tự phát sáng thêm cho nội thất**: tường trong `0.22`, chăn và gối `0.35`, bồn tắm `0.25`. Nhờ vậy ban đêm phòng trông như đang bật đèn, ấm cúng. Không làm tối màu nào.
9. **Export thêm**: ngoài 4 export bắt buộc còn có `ROOM`, theo yêu cầu của §10. `ROOM` gồm `x`, `z`, `yaw`, `back`, `left`, `height` và đa giác `floor`. Có thêm hàm thuần `roomToLocal(u, w)` để unit test kiểm 5 đỉnh sàn. Registry của track A chỉ đọc 4 export chuẩn nên các export thêm không ảnh hưởng.

## Vấn đề về kit (không sửa kit)

- Không thấy bug.
- Lưu ý cho track A và các builder khác: `aGlow` là `Float32Array`, nên glow 1.4 đọc lại thành 1.3999999. Test kiểu `g >= 1.4` sẽ trượt. Spec của homestay so với ngưỡng có dung sai (`> 1.399`, `> 1.599`).
