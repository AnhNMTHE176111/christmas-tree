# 04 · Scene: cây thông, đèn, ngôi sao, tuyết, nền, bloom

## Mục tiêu
Scene tĩnh đẹp "như game" ở 60 fps trên iPhone 14 Pro Max. Cây là particle phát sáng, có đèn dây xoắn, ngôi sao đỉnh, tuyết rơi, nền đêm có chân trời, bloom nhẹ.

## Kiến trúc (`src/scene/`)

- `app-scene.ts`: tạo `WebGLRenderer` (antialias off vì có bloom; `powerPreference: 'high-performance'`; `setPixelRatio(Math.min(devicePixelRatio, 2))`; `outputColorSpace = SRGBColorSpace`; `toneMapping = ACESFilmic`, exposure 1.1), `Scene`, `PerspectiveCamera` (fov 45, near .1, far 100), `Clock`, vòng `render(dt)`; resize theo `visualViewport`. Export `SceneHandles { renderer, scene, camera, root, tick(cb) }`.
- Tất cả vật thể gắn vào `root: Group` đặt tại gốc, để camera rig xoay `root` quanh trục Y (plan 05) thay vì xoay camera.

## Hệ toạ độ & kích thước
- Đơn vị: mét. Cây cao `TREE_HEIGHT = 4.2`, bán kính đáy `TREE_RADIUS = 1.5`, gốc tại y = 0.
- Camera mặc định: vị trí (0, 2.1, 7.2) nhìn vào (0, 1.9, 0). Trên màn dọc 430×932 cây phải chiếm ~70% chiều cao, còn chỗ cho hộp quà phía dưới và progress chip.

## Cây particle (`tree.ts`)

1. Sinh `N = 12 000` điểm theo hình nón: với mỗi i, `t = i/N`, `y = t * H`, bán kính tại y: `r(y) = R * (1 - y/H) ^ 0.9`; góc `θ = i * GOLDEN_ANGLE + noise`; bán kính thực `ρ = r(y) * (0.55 + 0.45 * rand^0.5)` (đậm ở ngoài, thưa ở trong). Tạo 5 "tầng" bằng cách nhân `r` với `1 + 0.12 * sin(y * 5.5)` để có hình tán lá nhiều tầng như tham khảo.
2. Dùng `THREE.Points` + `ShaderMaterial` tự viết:
   - attribute `aSize` (0.6–1.6), `aPhase`, `aColorMix`.
   - vertex: kích thước = `aSize * SIZE_BASE * (1 / -mvPosition.z)`; nhấp nháy `0.75 + 0.25 * sin(uTime * 2 + aPhase)`.
   - fragment: sprite tròn mềm (`smoothstep` theo khoảng cách tâm), màu mix giữa `--pine` và `--pine-light` theo `aColorMix`, cộng thêm "sương" trắng lạnh ở rìa (tham khảo có ánh xanh trắng).
   - `blending: AdditiveBlending`, `depthWrite: false`, `transparent: true`.
3. Thân cây: `CylinderGeometry` nâu tối nhỏ ở gốc (0.18 bán kính, 0.5 cao) + `ConeGeometry` mờ bên trong (màu `#0f3d2a`, opacity .9) để điểm không "xuyên thấu" khi nhìn qua.
4. Export `createTree(): { object: Group, update(time) }`.

## Đèn dây (`lights.ts`)
- Đường xoắn ốc từ đỉnh xuống đáy, 4,5 vòng: `θ = s * 4.5 * 2π`, `y = H * (1 - s)`, `ρ = r(y) * 1.02`.
- 220 sprite đèn (`InstancedMesh` của `PlaneGeometry` 0.07 với texture glow tròn, `AdditiveBlending`) màu theo tỉ lệ trong plan 03. Mỗi đèn có phase; cường độ `0.6 + 0.4 * sin(uTime*3 + phase)`; đổi màu nhẹ theo thời gian (hue shift ±5°).
- Thêm 1 `Line` mảnh màu vàng alpha .25 theo đường xoắn làm "dây".
- Thêm `PointLight` vàng ấm (intensity 1.2, distance 6) ở giữa thân cây để ánh lên tuyết nền và hộp quà; chỉ 1 light động.

## Ngôi sao đỉnh (`star.ts`)
- `ExtrudeGeometry` ngôi sao 5 cánh (bán kính ngoài .32, trong .14, dày .06) material `MeshStandardMaterial` màu vàng, `emissive` vàng, `emissiveIntensity` biến thiên.
- Trạng thái: `locked` (emissive .35, xoay chậm) → `unlocked` (emissive 2.2, pulse 1.0↔1.3 scale, thêm 120 particle lấp lánh bay quanh, `SpotLight` hướng xuống từ ngôi sao).
- Hàm `setUnlocked(boolean)`; chuyển trạng thái bằng GSAP 1,2 s.
- Là mục tiêu raycast cho thiệp 10 (name `card:10`).

## Tuyết (`snow.ts`)
- `Points` 1 200 hạt trong hộp 14×8×14 quanh cây; rơi với vận tốc riêng, lắc ngang `sin(time + phase)`; hạt ra khỏi đáy thì reset lên trên.
- Size theo khoảng cách, alpha .7, texture tròn mềm.
- Lớp tuyết "gần camera" 150 hạt to hơn, mờ hơn (parallax).

## Nền & mặt đất (`ground.ts`)
- Nền trời: `scene.background` = gradient texture (canvas 2×256) từ `--bg-deep` xuống `--bg-horizon`; thêm 300 sao nhỏ `Points` tĩnh trên bán cầu xa.
- Dãy núi: 2 lớp `PlaneGeometry` xa với alpha-map vẽ bằng canvas (đường chân trời gồ ghề), màu xanh tím nhạt dần. Rẻ hơn geometry thật.
- Mặt đất: `CircleGeometry` bán kính 8, `MeshStandardMaterial` trắng xanh, roughness 1; thêm gradient fog `scene.fog = Fog(bg-horizon, 9, 18)`.
- Đường ray tàu quanh gốc (tham khảo) là **tuỳ chọn M7**: `TorusGeometry` dẹt vàng + 60 thanh tà vẹt `InstancedMesh`.

## Post-processing (`postfx.ts`)
- `EffectComposer` + `RenderPass` + `UnrealBloomPass(strength .55, radius .4, threshold .85)`.
- Render composer ở `renderToScreen`. Nếu `fps` trung bình 2 s đầu < 50: giảm bloom strength về .35 và DPR về 1.5; nếu vẫn < 45: tắt bloom (vẫn đẹp nhờ additive particles).
- Đo fps bằng `requestAnimationFrame` delta trung bình trượt; hàm `getPerfTier(): 'high'|'mid'|'low'` dùng chung cho tuyết/particle.

## Auto-rotate & idle
- `root.rotation.y += 0.08 * dt` khi không có tương tác ≥ 4 s; ease vào trong 1 s (plan 05 kiểm soát).

## Acceptance criteria
- [ ] Trên iPhone 14 Pro Max Safari: ≥ 58 fps trung bình trong 10 s idle (đo bằng debug API `__xmas.perf()`).
- [ ] Draw calls ≤ 40 (renderer.info.render.calls) ở scene chính.
- [ ] Cây có ≥ 5 tầng nhìn rõ, đèn xoắn ốc nhấp nháy, ngôi sao, tuyết rơi, chân trời núi, bloom nhẹ.
- [ ] `tree.ts`, `lights.ts`, `snow.ts` không cấp phát bộ nhớ mỗi frame (không `new Vector3` trong update).
- [ ] Thay đổi `TREE_HEIGHT/RADIUS` trong config thì đèn, thiệp, hộp quà vẫn bám đúng cây.

## Rủi ro & dự phòng
- Bloom nặng trên DPR 3 → đã clamp DPR 2 và có perf tier.
- `Points` với 12k điểm sắp xếp alpha sai → additive + depthWrite false nên không cần sort.
- Nếu shader tự viết lỗi trên Safari (precision): khai báo `precision highp float` và tránh `fwidth`.

## Ghi chú implement (Opus, 2026-12-22, M1)
Mọi hằng số nằm trong `src/config.ts`. Hình dáng cây là hàm thuần trong `src/scene/tree-shape.ts` (`treeRadiusAt`, `treeEnvelopeAt`, `tierFraction`, `foliageU`, `TREE_TIP_Y`) — M3/M4 dùng các hàm này để bám cây.
- **5 tầng**: công thức `1 + 0.12·sin(y·5.5)` chỉ cho ~3,7 gợn và không nhìn ra tầng. Đổi sang răng cưa: `r(y) = envelope(y) · (1 − TREE_TIER_DEPTH · f^0.85)`, `f` = vị trí trong tầng (0 = mép váy dưới). Thêm 16% particle làm **viền sương sáng** ở mép dưới mỗi tầng và làm tối dải nằm dưới váy tầng trên (attribute `aBright`) → 5 tầng đọc rõ. Particle: 14 000 (trong ngân sách ≤ 15 000). Foliage bắt đầu từ y = 0.42 để thấy thân cây.
- **Nón bên trong**: nón màu phẳng hiện thành khối nón cứng, giả. Dùng `ShaderMaterial` fade theo fresnel (đặc khi nhìn thẳng, trong suốt ở viền), bán kính 0.45R, vẫn ghi depth để che particle phía sau.
- **Bloom**: `radius 0.4` tạo lớp sương xám phủ cả cây (đã kiểm bằng so sánh bật/tắt bloom). Hạ `radius` xuống **0.15**; strength 0.55 / threshold 0.85 giữ nguyên. Pipeline: `RenderPass → UnrealBloomPass → OutputPass` (OutputPass làm tone mapping ACES + sRGB).
- **Màu trời**: ACES làm tối màu xanh đậm gần như đen. Gradient trời dùng `SKY_GRADIENT` (sáng hơn token, đã bù cho ACES); fog dùng màu chân trời thực tế (stop cuối) để đất/núi tan liền vào trời.
- **Núi**: vì camera rig xoay `root` (cả thế giới), 2 plane phẳng sẽ bị nhìn thấy cạnh khi xoay. Dùng 2 **vòng trụ hở** (CylinderGeometry, BackSide) với texture canvas đường núi tuần hoàn → đúng ở mọi góc, vẫn 1 draw call/lớp.
- **Mặt đất**: bán kính 40 thay vì 8 để fog đưa mép đất về màu chân trời, không thấy mép đĩa.
- **Ngôi sao**: tên object là `star` (theo plan 05), `userData.pick = { type: 'star', id: 10 }` — không đặt tên `card:10`. Emissive lúc khóa 0.6 (plan 0.35 trông xỉn dưới ACES) + thêm quầng sáng billboard (halo) mạnh lên khi unlock. SpotLight + 120 sparkle tạo sẵn từ đầu (intensity/opacity 0) để unlock không phải compile shader.
- **Đèn**: `InstancedMesh` quad billboard trong vertex shader, chia đều theo độ dài cung xoắn; pulse + hue shift ±5° tính trên GPU. Cường độ đèn dùng đơn vị vật lý của three r188 nên số `PointLight` khác plan (xem config).
- **Tuyết**: rơi + lắc hoàn toàn trong vertex shader (0 việc CPU/frame). Lớp gần camera nằm trong `scene` (không xoay theo root).
- Perf tier: đo theo cửa sổ 2 s sau 0,5 s khởi động; `high→mid` nếu < 50 fps, `mid→low` nếu < 45. Thêm query `?tier=high|mid|low` để ép tier (screenshot trên GPU phần mềm). `renderer.info.autoReset = false` và reset mỗi frame để `drawCalls` đếm cả các pass bloom: hiện **29 draw call** ở tier high, 16 ở low.
- Không cấp phát trong update mỗi frame: tree/lights/snow/ground `update()` rỗng (thời gian qua uniform chung `shared.uTime`).
- Tự xoay khi idle do `CameraRig` (plan 05) đảm nhận.

## Ghi chú implement (polish) (Opus, 2026-12-22, M7)
Làm theo 2 mục "Ghi chú review" ở cuối plan 00. Hằng số mới nằm ở `src/scene/polish-config.ts` (không sửa `config.ts` để không đụng camera/cây/vị trí thiệp); các hằng số cũ tương ứng (`GROUND_COLOR`, `MOUNTAIN_LAYERS`, `STAR_EMISSIVE_*`, `STAR_HALO_*`, `SNOW_NEAR_SIZE`) không còn được dùng. Ảnh: `docs/screenshots/polish-{default,rotated,star}.png`. Draw call không đổi: **38** ở tier high (25 ở low).
- **Đất + sương**: màu đất `#4a5888` (trước `#b9c8f0` nhìn như nền xanh nhạt sáng). Shader đất (`onBeforeCompile` trên MeshStandardMaterial): vũng sáng ấm `exp(-r²/R²)` dưới gốc cây cộng vào emissive, làm tối dần ra xa (×0.6) để tiền cảnh giữ màu đêm, và vài đốm lấp lánh lạnh trên tuyết (hash theo ô, nhấp nháy theo `uTime`). Fog đổi sang `#25356f` (tối hơn stop chân trời của trời), chân núi tan vào đúng màu fog.
- **Núi**: vẫn 2 vòng trụ (2 draw call) nhưng texture vòng xa vẽ 2 dải núi → đọc ra 3 lớp. Đường núi 9 tần số + "gập" nhiễu cho đỉnh nhọn, không đều; được remap để đỉnh cao nhất nằm dưới mép texture (trước đây bị clamp thành cao nguyên phẳng). Thấp hơn (cao 9 m / 5,2 m), tối hơn, gradient tan hẳn vào màu fog tại cao độ mặt đất → không còn đường chân trời cứng.
- **Ngôi sao**: hình học đổi sang sao 3D có mặt vát (2 chóp, flat shading) thay cho extrude phẳng; emissive được tạo khối theo pháp tuyến và bán kính (lõi sáng, đầu cánh tối hơn). Halo: lõi + quầng rộng + tia chéo 4 cánh xoay chậm (cùng 1 draw call). Khi khóa: halo 0.55 + 25% hạt lấp lánh mờ (rõ ràng tối hơn khi mở). Khi mở: emissive 1.35, halo 1.0, toàn bộ hạt; emissive/halo/spot nhân thêm hệ số theo khoảng cách camera (0.75 ở ≤ 3.5 m → 1 ở ≥ 8 m; khoảng cách đo trong `onBeforeRender`, không cấp phát). Màu emissive lệch về `goldDeep` để ACES không đẩy thành trắng. Hết loá khi bay tới thiệp 10.
- **Thiệp mặt sau cây**: shader thiệp giờ xuất alpha = `smoothstep(-0.12, 0.22, facing)` (vẫn pha về màu tán khi mờ dần), `discard` khi gần 0; material `transparent` + vẫn ghi depth, `renderOrder 1.5` (sau nón trong, trước hạt lá). Dây treo dùng vertex color RGBA nên mờ cùng thiệp. Picking không đổi (hit proxy + pick occluder như cũ).
- **Glow "đã xem"**: sprite glow đặt sau thiệp 0.04 m làm thiệp nhìn xiên bị phủ trắng (thấy rõ ở góc nhìn thiệp 10, lỗi có từ M3). Đẩy ra sau 0.2 m và nhân `shade²`.
- **Tuyết gần**: size 0.055 → 0.036, alpha ×0.55 → ×0.42.
- Không sửa `postfx.ts`/`lights.ts`: giảm sáng ngôi sao bằng emissive theo khoảng cách là đủ, không cần đổi bloom.
