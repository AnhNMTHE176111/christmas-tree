# Ghi chú implement – Tây Hồ River View (`tay-ho-riverview`, track C1)

> Opus, 2026-12-22. File: `src/scene/landmarks/tay-ho-riverview.ts`, test: `tests/unit/landmark-tay-ho-riverview.spec.ts`.

## Số liệu

| Mục                                   | Giá trị                                             |
| ------------------------------------- | --------------------------------------------------- |
| Tam giác (tier high/mid, có biển tên) | **1 830 / 1 900**                                   |
| Tam giác core (tier low)              | 1 746 (95 %)                                        |
| Không có biển tên                     | 1 814                                               |
| Draw call                             | 1 (`__harness.drawCalls = 1`)                       |
| `checkLandmark`                       | `[]` trên cả 3 tier                                 |
| Đỉnh có `aGlow > 0`                   | 1 098 (yêu cầu ≥ 400)                               |
| Điểm cao nhất                         | 6.73 m tính từ mặt đất (đỉnh chữ RIVERVIEW), ≤ 6.75 |

## Góc chụp đã dùng (harness §4.6, cổng 5214)

- App: `node landmark-shot.mjs tay-ho-riverview …-app.png "" 430 739 5214`
- Low: `"&tier=low"` 430×739
- Đối chiếu ảnh: `"&daylight=1&view=photo&az=-32&el=-12&dist=12&ty=3.3"` 900×1200. Góc gợi ý của plan (`az=-28&el=-8&dist=10&ty=3.6`) cắt mất đỉnh tháp ở khung 900×640, nên lùi camera và hạ thấp hơn cho giống góc chụp từ dưới đường của ảnh gốc.
- Thêm hai góc kiểm tra ban đêm `view=photo&az=±60&el=10&dist=16&ty=3` (ứng với lúc vòng xoay công trình ra hai bên cây).

## Checklist đặc điểm nhận diện (đối chiếu `…-day.pair.png`)

| #   | Đặc điểm                                          | Kết quả | Nhận xét                                                                                                                                      |
| --- | ------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | rounded half-cylinder end on the left             | ✔       | Nửa trụ 8 mặt bên trái, vươn tới x = −3.4; ở góc ảnh gốc đọc rõ là đầu tròn, ở góc app vẫn thấy cửa sổ bị nén dần về mép trái.                |
| 2   | cream and tan horizontal bands wrapping the curve | ✔       | 18 băng nâu nhạt ôm quanh đầu cong, cửa sổ nằm giữa các băng kem đúng như ảnh.                                                                |
| 3   | brown lower floors with grey panels               | ✔       | Đế nâu cao 1.35 m (≈ 20 % chiều cao như ảnh) chạy liền từ đầu cong sang hết khối đế phải, panel xám 4 hàng, vài ô sáng.                       |
| 4   | dark-brown vertical fins on the flat facade       | ✔       | Nẹp sẫm ở chỗ nối đầu cong, mỗi 2 cột cửa sổ, và ở mép phải; nẹp giữa dày hơn như trong ảnh.                                                  |
| 5   | second slab tower behind on the right             | ✔       | Toà sau thấp hơn một chút (5.45 so với 5.8), lùi sau 1.3 m, nối với tháp chính bằng dải lõm nâu, có 2 sọc đứng nâu sẫm và một sọc ở mép trái. |
| 6   | red RIVERVIEW sign on the roof of the curved end  | ✔       | Chữ đỏ tự phát sáng (`glow 0.9`) trên mái đầu cong, xoay −15° theo hướng đầu cong như ảnh; đọc được ở ảnh app 430×739.                        |
| 7   | flat roofs with parapet blocks                    | ✔       | Mái bằng phủ tuyết, tum mái trên cả hai toà.                                                                                                  |

Ba vòng chỉnh chính (mỗi vòng đều chụp lại và so cặp ảnh):

1. Dựng đúng công thức §9 → nhận ra khe hở lớn giữa tháp chính (mép −0.5) và toà sau (từ 1.0): ảnh gốc không có khe này, hai toà đứng sát nhau.
2. Kéo thân phẳng tới x = 0 (8 cột cửa sổ), toà sau 0.35…3.15 sát bên, thêm dải lõm `JOINT`; đế nâu cao bằng đế đầu cong; sọc toà sau đổi sang nâu sẫm.
3. Thu hẹp toà sau (0.35…2.85, 7 cột) và khối đế (tới 3.0) cho dáng mảnh và cao hơn như ảnh; nẹp giữa dày hơn.
4. Kiểm tra góc ±60° ban đêm: tường hồi bên phải trống trơn → thêm cửa sổ ở hồi tháp chính, hồi toà sau và panel xám ở hông khối đế.

## Chỗ làm khác công thức §9 (và lý do)

- **Thân phẳng tới x = 0** thay vì −0.5, 8 cột cửa sổ `cellW 0.3`, cửa sổ cao 0.12 (ảnh có cửa ban công cao hơn cửa đầu cong). Lý do: ảnh gốc không có khe giữa hai toà.
- **Nẹp đứng** ở x = −2.43 (chỗ nối), −1.82, −1.22 (dày), −0.62, và mép phải −0.035; rộng 0.06–0.10. Công thức gốc chỉ có 3 nẹp 0.05.
- **Khối đế** cao `1.35` (bằng đế đầu cong) thay vì `1.0`, chạy 0…3.0; panel 6 × 4. Ảnh cho thấy đế 5 tầng liền một dải.
- **Toà sau** `x 0.35…2.85`, `y 1.35…5.45`, mặt trước z = −0.25; 7 × 15 cửa sổ; sọc dọc màu `#6e4a33` (sẫm hơn `#b98f62` của plan, vì trong ảnh là khe lõm nâu sẫm); thêm dải lõm `JOINT #9a7552` nối hai toà.
- **Biển RIVERVIEW**: `push(-2.55, 5.8, 0.75, -15)`, rộng 1.4 (plan: `push(-2.6, 5.8, 0.55, 12)`, rộng 1.5). Lý do: (a) yaw âm để biển quay theo đầu cong như ảnh; (b) z = 0.75 để mép mái không che chân chữ khi nhìn từ camera app (camera thấp hơn mái); (c) với vị trí của plan, đầu trái tấm chữ ra ngoài đường tròn `R + 0.05` mà unit test §9 yêu cầu.
- **Thêm** cửa sổ ở hồi phải tháp chính (3 × 18), hồi phải toà sau (3 × 15), panel ở hông khối đế (4 × 4) để góc nhìn ±60° không lộ tường trống.
- Unit test riêng theo §9 đều có: đỉnh core `x < −3.3`; mọi đỉnh core cao > 1 m với `x < −2.45` nằm trong đường tròn `R + 0.05`; điểm cao nhất ở `x < 0` và ≥ 6.5 m; toà sau có đỉnh `x > 1, z < −0.3, y > 5.5`; ≥ 400 đỉnh phát sáng.

## Vấn đề với kit

Không gặp bug. Ghi nhận nhỏ: `landmark-shot.mjs` cần đường dẫn ảnh gốc tuyệt đối khi chạy trong worktree, vì `assets/inbox/` nằm trong `.gitignore` nên không có trong worktree.
