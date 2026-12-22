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

## Ghi chú implement (Opus, 2026-12-22)
File: `src/scene/ornaments.ts` (three.js), `src/scene/ornament-layout.ts` (sampling thuần, không import three → unit test), `src/scene/ornament-textures.ts` (texture bông tuyết canvas + geometry nơ), `src/scene/ornament-config.ts` (mọi hằng số). Test: `tests/unit/ornaments.spec.ts`. Ảnh: `docs/screenshots/ornaments-{default,rotated,closeup,low}.png`.
- **Draw call**: thêm đúng **5** (quả cầu bóng, quả cầu mờ, nắp vàng, nơ, bông tuyết). Đo bằng `__xmas.perf()`: tier high **43** (trước 38), tier low **30** (trước 25). Không làm chuỗi hạt cườm tuỳ chọn (cây đã đủ dày, đèn xoắn vẫn là điểm nhấn).
- **Số lượng** (nhiều hơn plan để gần độ dày ảnh tham khảo; instance rẻ, không thêm draw call): high 150 quả cầu / 34 bông tuyết / 16 nơ + 1 nơ ngôi sao; mid 125 / 28 / 16; low 60 / 12 / 16. Lower tier chỉ giảm `mesh.count` (vẽ N phần tử đầu, vẫn trải đều vì thứ tự Poisson). Low còn tắt env map (đổi `envMap = null` + tăng self-light), compile lại 1 lần khi đổi tier.
- **Kích thước**: quả cầu r 0.05 / 0.064 / 0.082 (plan 0.045/0.06/0.08; nhỏ hơn thì ở khoảng cách mặc định ~12 m không đọc được). Sphere 18×12 segment thay vì 20×14 (150 instance). Bông tuyết 0.20–0.26 m, nơ rộng 0.30 m, nơ ngôi sao ×2.
- **Màu & bloom**: tỉ lệ màu đúng plan (chia theo tỉ lệ chính xác rồi xáo, không random từng quả). Env map `RoomEnvironment` qua PMREM chỉ gán cho 4 material đồ trang trí (`scene.environment` không đổi). Env intensity 0.6 (bóng) / 0.45 (mờ) / 0.5 (nơ): với 1.0 phản chiếu phòng quá sáng, ACES đẩy đỏ thành hồng và vàng thành kem. Thêm self-light ∝ albedo (0.06, low 0.32) qua `onBeforeCompile` để màu vẫn đọc được ở mặt tối. Trắng ngọc đổi `#f4f1ea` → `#ebe6dc` để không loá thành quả cầu phát sáng. Threshold bloom giữ nguyên; chỉ điểm highlight và bông tuyết lúc lấp lánh vượt ngưỡng.
- **Mặt sau cây**: tán là particle cộng màu, không che được gì, nên "lá che tự nhiên" không xảy ra. Vertex shader co mỗi instance về 0 theo hướng của nó so với camera (`smoothstep(-0.42, -0.12, facing)`, giống cách thiệp mờ dần): ở viền bóng cây vẫn đủ to, ra sau thì biến mất. Không cấp phát gì mỗi frame (chỉ uniform).
- **Bông tuyết**: `ShaderMaterial` riêng (texture canvas 128 px, 6 cánh, 2 cặp nhánh, đầu hình thoi), xoay quanh pháp tuyến + lấp lánh `0.72 + 0.3·sin(2t + phase)` + thỉnh thoảng loé, tất cả trong vertex shader. Trong suốt, `depthWrite false`, `renderOrder 2.5` (sau particle).
- **Nơ**: 2 cánh = torus mập ép dẹt theo chiều sâu và bóp nhỏ về phía nút (giọt nước), 2 đuôi = plane cong có khấc chữ V, nút = sphere dẹt; merge thành 1 geometry. Nơ dưới ngôi sao là instance 0, mỗi frame quay về phía camera quanh trục cây (tính trên CPU với biến tạo sẵn, chỉ ghi lại matrix khi góc đổi > 0.001 rad).
- **Vị trí**: Poisson-disc (dart throwing, lưới băm 3D) 440 điểm, seed cố định `ORNAMENT_SEED`. Mật độ ∝ `r(y)^0.3 · (1 + 0.2(1−u)) · (0.35 + 0.65(1−f)^1.2)`, f ≤ 0.78 (ưu tiên mép váy tầng, nửa dưới nhiều hơn; mũ 0.3 thay vì diện tích thuần để ngọn không trống). Có độ rủ ở mép váy giống particle. Thiệp lọc sau sampling: mỗi thiệp là 1 capsule từ giữa mép dưới thiệp lên đỉnh dây treo, bán kính 0.32 m. Phần còn lại chia lần lượt cho cầu/tuyết/nơ theo thâm hụt (interleave), nơ cách nhau ≥ 0.5 m. Màu và cỡ quả cầu chia theo thứ tự; độ sáng, bóng/mờ, pha xoay của bông tuyết lấy theo index trong pool nên ổn định. Giới hạn y tính theo phần thò ra của từng loại: không gì xuống dưới y 0.35, không gì lên trên 3.95 (0.25 m dưới ngọn). Sampling ~50 ms một lần lúc khởi động (cache).
- **Seed thiệp (không sửa `main.ts`)**: `buildWorld` nhận option mới `cardSeed?`; nếu không truyền thì đọc seed từ `localStorage['xmas-tree:v1']` (`seedFromStoredState`, cùng định dạng store ghi). `createStore` ghi state ngay khi tạo và được gọi trước `buildWorld`, nên lần đầu vào cũng đã có seed. Nếu storage hỏng (chế độ riêng tư) thì không loại trừ cho đến khi gọi `excludeCards`. **Một dòng cho người tích hợp** (khuyến nghị, để đúng cả khi storage hỏng và sau `__xmas.reset()` vì reset đổi seed): sau khi tạo `cards3d` và trong `reset` của debug, gọi `world.ornaments.excludeCards(cards3d.placements());`.
- **Không chặn tap**: đồ trang trí chỉ ở layer 0, không thêm vào pick occluder; picker chỉ raycast layer PICKABLE.
- API: `world.ornaments.{update, setTier, excludeCards, excludeNear(points, radius?), counts(), layout()}`; tên mesh `ornament-baubles`, `ornament-baubles-matte`, `ornament-caps`, `ornament-bows`, `ornament-snowflakes`.
- Không làm hiệu ứng lắc nhẹ 0.6° cả nhóm (tuỳ chọn trong plan); highlight đã trượt trên quả cầu khi cây xoay.
- **Kiểm thử**: `npm run check` xanh (16 file, 183 test; `ornaments.spec.ts` 16 test). E2e trên nhánh này: màn hình bắt đầu (index.html) chưa được `main.ts` ẩn nên 14 test cần chạm/kéo fail vì dialog `#start` chặn input, không liên quan đồ trang trí. Chạy lại cùng bộ spec với bản copy helpers xoá `#start` sau khi ready: mobile-chromium **19 passed, 5 skipped** (start/fallback), perf 43 draw call; mobile-webkit 18 passed, 1 fail "real double-tap … box2" (fail cả khi ẩn đồ trang trí → lỗi timing double-tap của WebKit trên GL phần mềm, đã ghi ở plan 11).
