# 14 · Đồ trang trí trên cây (quả cầu, bông tuyết, nơ)

> Yêu cầu bổ sung từ chủ dự án (2026-12-22) sau khi xem bản chạy local: "cây thông đang khá đơn giản, thêm vật thể trang trí bông tuyết, quả cầu… cho đẹp". Ảnh tham khảo: cây thông thật trang trí dày đặc quả cầu đỏ/vàng/trắng bóng, bông tuyết trắng, nơ đỏ và nơ vàng ánh kim, ngôi sao vàng có nơ đỏ bên dưới.

## Mục tiêu
Cây nhìn "được trang trí đầy đủ" như ảnh tham khảo mà vẫn giữ phong cách particle phát sáng, vẫn 60 fps, không che thiệp, không chặn tap.

## Thành phần (`src/scene/ornaments.ts`, hằng số trong `src/scene/ornament-config.ts`)

| Loại | Số lượng | Cách dựng | Draw call |
|------|----------|-----------|-----------|
| Quả cầu (bauble) | ~90, 3 cỡ (r 0.045 / 0.06 / 0.08) | 1 `InstancedMesh` `SphereGeometry(1, 20, 14)` + `instanceColor`; `MeshStandardMaterial` metalness .85 roughness .22; env map PMREM từ `RoomEnvironment` (chỉ gán cho material đồ trang trí, không đổi `scene.environment` của cả scene). Màu theo tỉ lệ: đỏ `#c8102e` 40%, vàng `#d4a017` 30%, trắng ngọc `#f4f1ea` 20%, bạc `#c0c6cc` 10%. Một số quả trắng/vàng dùng roughness cao hơn (mờ) bằng cách tách 2 InstancedMesh: bóng và mờ. | 2 |
| Nắp quả cầu | = số quả cầu | 1 `InstancedMesh` `CylinderGeometry` nhỏ màu vàng kim, đặt ở đỉnh mỗi quả | 1 |
| Bông tuyết | ~22 | 1 `InstancedMesh` `PlaneGeometry` với texture bông tuyết 6 cánh vẽ bằng canvas (trắng, alpha), hướng ra ngoài thân cây, xoay nhẹ quanh trục pháp tuyến, nhấp nháy nhẹ emissive | 1 |
| Nơ | ~12 (đỏ 7, vàng 5) | Geometry nơ dựng bằng code (2 cánh = `TorusGeometry` dẹt hoặc `ExtrudeGeometry` hình giọt, 2 đuôi = plane cong, nút giữa), merge thành 1 geometry, `InstancedMesh` + `instanceColor`, material satin (roughness .45, metalness .3) | 1 |
| Nơ dưới ngôi sao | 1 | Cùng geometry nơ, to hơn (×2.2), màu đỏ, gắn dưới ngôi sao | 0 (nằm trong instanced nơ) |
| (Tuỳ chọn) Chuỗi hạt cườm | 1–2 dây | `InstancedMesh` hạt nhỏ vàng chạy theo đường xoắn lệch pha với đèn | 1 |

Tổng thêm ≤ 6 draw call. Ngân sách mới: ≤ 46 draw call ở tier high.

## Vị trí
- Phân bố trên bề mặt tán theo `treeEnvelopeAt(y)` / `treeRadiusAt(y)` (`src/scene/tree-shape.ts`): đặt hơi nhô ra ngoài mép từng tầng lá (ρ = envelope × 0.98–1.03), ưu tiên mép dưới của mỗi tầng (nơi cành chìa ra) để nhìn như treo trên cành.
- Sampling: Poisson-disc trên mặt nón theo seed cố định (`mulberry32`, seed riêng hằng số, không dùng seed người dùng, để cây lúc nào cũng giống nhau). Khoảng cách tối thiểu giữa 2 đồ trang trí ≈ 0.16 m.
- Mật độ: nhiều hơn ở nửa dưới (tán rộng), ít hơn ở ngọn; không đặt trong 0.25 m cuối cùng gần ngọn (để ngôi sao thoáng).
- **Tránh thiệp**: lấy vị trí 9 thiệp từ `layoutCards(seed)` (`src/cards/card-layout.ts`) theo seed của store; loại mọi đồ trang trí cách thiệp < 0.32 m (kể cả dây treo). Vì seed thiệp đến từ store, `createOrnaments({ cardPlacements })` nhận danh sách vị trí từ nơi gọi.
- **Tránh hộp quà**: không đặt dưới y = 0.35.
- Quả cầu có dây treo ngắn? Không cần (nắp vàng là đủ).

## Hiệu ứng
- Quả cầu: ánh phản chiếu từ env map + highlight nhỏ; khi `root` xoay, highlight trượt trên bề mặt tạo cảm giác bóng thật. Không animate từng quả (tiết kiệm CPU); có thể lắc cực nhẹ cả nhóm bằng vertex shader (`onBeforeCompile`) theo `uTime` + instance id: biên độ 0.6°.
- Bông tuyết: xoay chậm quanh pháp tuyến, emissive lấp lánh `0.6 + 0.4 sin(t·2 + phase)` qua shader chunk.
- Bloom: quả cầu không được bloom quá (giữ threshold hiện tại); bông tuyết trắng được phép glow nhẹ.
- Ở mặt sau cây: đồ trang trí bị tán lá che tự nhiên (depthTest bật). Không cần fade như thiệp.

## Tích hợp
- `buildWorld` (`src/scene/world.ts`) tạo ornaments, gắn vào `app.root`, trả về trong `World` (`world.ornaments`), gọi `update(time)` trong tick.
- Vì thiệp phụ thuộc seed store, `buildWorld` nhận thêm option `cardPlacements?: CardPlacement[]` (hoặc ornaments có hàm `excludeNear(points)` gọi sau khi cards được tạo). Chọn cách ít đụng `main.ts` nhất; ghi lại trong "Ghi chú implement".
- Perf tier `low`: giảm còn ~50 quả cầu, 12 bông tuyết, tắt env map (dùng màu + emissive nhẹ).
- Đồ trang trí **không** nằm trên layer PICKABLE và không thêm vào pick occluder, nên không chặn tap thiệp/ngôi sao/hộp quà.

## Acceptance criteria
- [ ] Ảnh chụp mặc định 430×932: cây nhìn được trang trí dày như ảnh tham khảo (quả cầu đỏ/vàng/trắng/bạc, bông tuyết trắng, nơ đỏ/vàng, nơ đỏ dưới ngôi sao), vẫn thấy rõ đèn xoắn và particle.
- [ ] Không đồ trang trí nào che số thiệp; khoảng cách tới thiệp ≥ 0.32 m (unit test).
- [ ] Draw call ≤ 46 tier high; không cấp phát bộ nhớ mỗi frame.
- [ ] Toàn bộ e2e hiện có vẫn xanh (tap thiệp, ngôi sao, hộp quà không bị chặn).
- [ ] Unit test: sampling deterministic, khoảng cách tối thiểu, không đặt dưới y 0.35 hoặc gần ngọn, loại trừ quanh thiệp.
