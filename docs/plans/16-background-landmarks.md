# Plan 16 – Vòng nền quanh cây: biển LED + 5 công trình kỷ niệm

> **Mục tiêu:** đặt 6 vật thể 3D **cố định** thành một vòng quanh cây thông. Xoay cây tới đâu thì thấy vật thể tới đó. Đây là phông nền: không bấm được, không cản thao tác, không làm tụt fps.
> **Phụ thuộc:** 04 (scene, fog, bloom), 05 (camera rig), 14 (pattern material tự phát sáng), 11 (debug API, test).
> **Người viết:** Fable, 2026-12-22. **Người làm:** 6 agent Opus chạy song song, mỗi agent một worktree (§3).
> **Trạng thái:** đã implement và tích hợp (2026-12-22, xem §17). Code trong plan này (`kit.ts`, template, harness) đã được chạy thử ngoài repo: `tsc` strict, `eslint`, `prettier`, Vitest và render thật trên Chromium đều qua.

Agent builder chỉ cần đọc **§2.2–2.3, §3, §4 và đúng một mục của mình** (§6–§10). Agent track A đọc §1–§5 và §11–§13.

---

## 1. Yêu cầu và quyết định đã chốt

Lời chủ dự án (2026-12-22):

> "bây giờ tôi sẽ cần update thêm những mục sau ở Background đặt xung quanh cây thông noel, để khi xoay đến đâu sẽ nhìn thấy mỗi vật thể 3D đấy, và chúng sẽ nằm cố định luôn […] Dòng chữ bằng Led cố định ở phía sau nhé, và có hiệu ứng 1 vài chữ cái nhấp nháy như kiểu chập điện ấy: Merry Christmas Nguyệt. Đây sẽ là hướng đầu tiên nhìn thấy."

Sau đó chủ dự án gửi ảnh của chính mình cho từng địa điểm: "hãy extract nó ra và làm vật thể 3D tương ứng nhé, nhớ test kỹ và làm chuẩn hình ảnh đó".

**Thứ tự vòng (chủ dự án đã chốt, không còn là câu hỏi mở).** Vuốt từ trái sang phải thì lần lượt gặp:

| Ô | `id` | Vật thể | Ảnh gốc của chủ dự án | `LIFT` | Ngân sách tam giác | Track |
|---|------|---------|------------------------|--------|--------------------|-------|
| 0 | `led-sign` | Biển LED "Merry Christmas Nguyệt", ngay sau cây lúc mở trang | – | – | 0 (≤ 4 096 điểm) | A |
| 1 | `thang-long-capital` | Chung cư Thăng Long Capital | `assets/inbox/thang-long-capital.png` | 0 | 1 900 | B1 |
| 2 | `fpt-university` | ĐH FPT Hòa Lạc | `assets/inbox/fpt-university.png` | 2.0 | 2 200 | B2 |
| 3 | `dai-hoc-cong-doan` | Trường ĐH Công đoàn | `assets/inbox/dai-hoc-cong-doan.png` | 1.5 | 1 400 | B3 |
| 4 | `tay-ho-riverview` | Chung cư Tây Hồ River View | `assets/inbox/tay-ho-riverview.png` | 0 | 1 900 | C1 |
| 5 | `homestay` | Căn phòng homestay (Lạc Long Quân) | `assets/inbox/homestay-lac-long-quan.png` | 2.4 | 1 200 | C2 |

Các quyết định thiết kế:

1. **Ảnh của chủ dự án là tham chiếu chính.** Mỗi mô hình phải khớp ảnh ở mức một sa bàn low-poly làm được. Mỗi mục builder có *checklist đặc điểm nhận diện* rút từ đúng tấm ảnh đó; chưa tick đủ thì chưa xong. Ảnh web chỉ để bù góc khuất (§14).
2. **Dựng bằng code, không tải model, không dùng ảnh làm texture.** Mỗi công trình là một `Mesh` gộp, màu theo đỉnh, cửa sổ sáng bằng thuộc tính `aGlow`, chữ vẽ bằng canvas. Không thêm dependency.
3. **Cảnh đêm Giáng sinh.** Màu vật liệu lấy đúng theo ảnh (ban ngày) nhưng ánh sáng là đêm: tường tối dịu, cửa sổ và biển hiệu sáng ấm, mái phủ tuyết. Khi đối chiếu với ảnh thì dùng chế độ `daylight` của debug để so màu cho công bằng.
4. **Mỗi vật thể đứng trên một ụ tuyết.** Công trình thấp và rộng (FPT, Công đoàn, homestay) đứng trên đồi tuyết cao hơn (`LIFT`) để nhô lên khỏi nửa dưới của cây, vì cây che mất phần giữa (§2.3).
5. **Nửa vòng phía camera luôn ẩn.** Vật thể chỉ hiện khi nằm phía sau cây, và "mọc lên từ tuyết" khi xoay tới (§2.4).

---

## 2. Bố cục vòng nền

### 2.1 Hệ toạ độ và công thức (module thuần `src/scene/landmarks/layout.ts`, track A)

Rig **xoay `app.root`** quanh trục Y (`yaw`), camera đứng yên ở phía +Z. Vì vậy vòng nền phải là **con của `app.root`**. Một điểm có góc `θ` trong `root` (x = sin θ · ρ, z = cos θ · ρ) có góc thế giới `θ + yaw`; góc thế giới 0 là hướng về camera, π là ngay sau cây.

```ts
export const LANDMARK_RING_RADIUS = 8.5;
export const LANDMARK_IDS = ['led-sign', ...LANDMARK_SLUGS] as const; // 6 ô, đúng thứ tự bảng §1
export type LandmarkId = (typeof LANDMARK_IDS)[number];
export const SLOT_STEP = (Math.PI * 2) / LANDMARK_IDS.length; // 60°

/** Góc của ô k trong group `landmarks` (ô 0 nằm ở -Z của group). */
export const slotAngle = (k: number): number => Math.PI - k * SLOT_STEP;
/** Vị trí tâm ô k trong group. */
export const slotPosition = (k: number): [number, number, number] => [
  Math.sin(slotAngle(k)) * LANDMARK_RING_RADIUS,
  0,
  Math.cos(slotAngle(k)) * LANDMARK_RING_RADIUS,
];
/** rotation.y của ô k: +Z cục bộ quay về tâm cây, +X cục bộ là bên phải khi nhìn từ cây. */
export const slotRotationY = (k: number): number => slotAngle(k) + Math.PI;
/** Yaw của rig để ô k nằm ngay sau cây. */
export const faceYaw = (k: number, frontTheta: number): number => -frontTheta + k * SLOT_STEP;
/** 1 = ngay sau cây, 0 = ngang hông, -1 = giữa camera và cây. */
export const behindness = (k: number, frontTheta: number, yaw: number): number =>
  -Math.cos(slotAngle(k) + frontTheta + yaw);
/** 0 = ẩn, 1 = hiện hẳn. */
export const riseOf = (b: number): number => smoothstep(RISE_START, RISE_END, b); // 0.10, 0.34
```

- Group `landmarks` có `rotation.y = frontTheta`, với `frontTheta = card1.theta` (góc đang hướng về camera ở yaw mặc định; `main.ts` đang gọi `rig.setDefaultYaw(-card1.theta)`). Nhờ vậy ô 0 (biển LED) luôn ngay sau cây lúc mở trang, dù seed bố trí thiệp là gì. Sau `__xmas.reset()` (đổi seed) phải gọi lại `setFrontTheta`.
- Kéo trái → phải làm `yaw` tăng (`rig.rotateBy(dx * YAW_PER_PX)`), auto-rotate cũng tăng `yaw`. Khi `yaw` tăng thì ô `k + 1` đi từ mép phải vào giữa. Vì vậy thứ tự ô tăng dần đúng với thứ tự chủ dự án đưa.

### 2.2 Kích thước một ô (builder phải tuân theo)

Khung cục bộ của mỗi vật thể: **+X = bên phải khi nhìn từ cây, +Y = lên, +Z = hướng về cây**. Đơn vị là mét của scene. Trong lúc dựng, `y = 0` là **mặt trên của ụ tuyết** (kit tự nâng lên `0.55 + LIFT`).

| Giới hạn | Giá trị | Ai kiểm |
|----------|---------|---------|
| Bề ngang phần nổi trên ụ | `|x| ≤ 3.6` | `checkLandmark` |
| Bề sâu phần nổi trên ụ | `|z| ≤ 1.95` | `checkLandmark` |
| Chân công trình (đỉnh có `y ≤ 0.2`) | nằm trong mặt ụ: `(|x|/4.0)⁴ + (|z|/1.95)⁴ ≤ 1` | `checkLandmark` |
| Điểm cao nhất tính từ mặt đất | `≤ 6.75` (tức cao tối đa `6.2 − LIFT` tính từ mặt ụ) | `checkLandmark` |
| Số tam giác (tier high) | theo bảng §1, đã gồm ụ tuyết 84 và biển tên 16 | `checkLandmark` |
| Số draw call | 1 | `checkLandmark` |

Mặt ụ là hình "siêu elip": các hình chữ nhật an toàn là `±3.6 × ±1.4`, `±3.4 × ±1.5`, `±3.0 × ±1.7`. Chi tiết sát mặt ụ (sân, bậc thềm, decal) phải nổi lên ít nhất `0.02` để không z-fight với mặt tuyết.

Với R = 8.5 và 6 ô cách nhau 60°, hai ụ kề nhau không đè lên nhau ở mặt trên (góc chiếm chỗ lớn nhất 27° < 30°); chân đồi tuyết của ô có `LIFT` có thể chạm chân ô bên cạnh, tuyết liền tuyết là chấp nhận được.

### 2.3 Cây che mất phần giữa: bố cục theo "hai cánh và phần trên cao"

Đo bằng công thức của `CameraRig.handleResize()` (script chiếu hình, viewport iPhone 14 Pro Max 430×739, khoảng cách vừa khung 10.29 m, mặt phẳng vòng ở cách camera 18.8 m, 47.9 px/m):

| Độ cao tính từ mặt đất (m) | 0.55 | 1.5 | 2.5 | 3.5 | 4.5 | 5.5 |
|-----------------------------|------|-----|-----|-----|-----|-----|
| Nửa bề ngang bị cây che (m), 430×739 | 2.00 | 1.68 | 1.33 | 0.96 | 0.58 | 0.22 |
| Nửa bề ngang bị cây che (m), 430×932 | 1.85 | 1.53 | 1.18 | 0.81 | 0.42 | 0.20 |

- Màn dọc chỉ thấy **±4.5 m** ở mặt phẳng vòng (±4.0 m trên máy 932 px). Một vật thể rộng 7.2 m ra khỏi màn hình khi lệch 57°–64° so với chính diện.
- Hệ quả cho builder: **đặt đặc điểm nhận diện ở hai cánh (`|x| > 1.3`) hoặc trên cao**. Vùng giữa-thấp sẽ bị cây che khi vật thể ở chính diện, và chỉ lộ ra khi người dùng xoay lệch 10°–40°.
- Đây là lý do có `LIFT`: FPT (cao 3.1 m), Công đoàn (4.6 m) và căn phòng (2.7 m) nếu đặt sát đất sẽ gần như nằm trọn sau cây. Nâng lên đồi tuyết 1.5–2.4 m thì phần lớn công trình nằm ở vùng cây chỉ che ±0.2 đến ±1.3 m.

### 2.4 Ẩn nửa vòng phía camera ("mọc lên từ tuyết")

Camera cách tâm 4.5–12.5 m, vòng nền bán kính 8.5 m: vật thể ở nửa phía camera sẽ chắn ngay trước ống kính. Vì vậy mỗi frame, với từng ô:

```
b    = behindness(k, frontTheta, rig.yaw)
rise = smoothstep(0.10, 0.34, b)          // b = cos(độ lệch so với chính diện): 0.34 ↔ 70°, 0.10 ↔ 84°
rise ≤ 0.001  → group.visible = false
ngược lại     → group.visible = true; group.scale.y = rise   (biển LED: uniform uFade = rise)
```

- Vật thể hiện đủ trong khoảng lệch ±70°, biến mất hẳn ngoài ±84°. Trên màn dọc, đoạn chuyển 70°–84° nằm ngoài màn hình nên không ai thấy "pop". Trên màn ngang/desktop thì thấy vật thể mọc lên từ tuyết ở rìa, đó là chủ ý.
- Tối đa **3 ô hiện cùng lúc** (độ lệch 0° và ±60°), nên vòng nền thêm nhiều nhất 3 draw call.
- `matrixAutoUpdate = false`; chỉ `updateMatrix()` khi `rise` đổi quá `1e-3`. Không cấp phát mỗi frame.
- `prefers-reduced-motion`: không tween, bật/tắt tại `b = 0.22`.

### 2.5 Vì sao R = 8.5 và không đè lên thứ khác

- Gần cây nhất là chân đồi tuyết phía trước (z cục bộ ≤ 3.45), tức cách trục cây ≥ 5.0 m. Cây bán kính 1.5 m, vòng quà 1.9 m, thiệp treo trên cây: còn hở hơn 2.5 m.
- Hộp tuyết rơi 14×8×14 nằm trọn bên trong vòng. Núi nền ở bán kính 30 và 38, mặt đất bán kính 40: vòng nền nằm trước núi, trên mặt đất.
- Fog của scene (`near 9`, `far 18`, dời theo khoảng cách vừa khung) tại mặt phẳng vòng có hệ số 0.56–0.74, quá mù để nhận ra công trình. Material của vòng nền nhân hệ số fog với `uFogScale = 0.45`: còn sương nhẹ để tách lớp với cây, vẫn nhận ra màu.
- Biển LED cao 5.05–7.9 m: vòm chữ nằm trên ngôi sao (đỉnh sao 4.74 m), tên nằm bên phải ngôi sao, trái tim bên trái (§5.5).

---

## 3. Chia việc song song (6 agent, 6 worktree, không trùng file)

**Bước 0 (điều phối viên, trước khi tách worktree).** Tạo một commit nền gồm: plan này, file `src/scene/landmarks/kit.ts` chép **nguyên văn** từ §4.3, và 3 dòng `.gitignore`: `landmark-harness.html`, `landmark-shot.mjs`, `assets/inbox/` (xem câu hỏi mở 6). Bản `kit.ts` đã kiểm chứng nằm ở `C:\Users\anhla\AppData\Local\Temp\claude\s\402287162342\scratchpad\kit\src\scene\landmarks\kit.ts`. Nếu không làm được bước 0 thì mỗi agent tự tạo `kit.ts` từ §4.3, giống từng byte, để git gộp sạch.

| Track | Việc | File được tạo/sửa (chỉ những file này) |
|-------|------|-----------------------------------------|
| **A** | Khung vòng nền + biển LED + debug API + e2e mức vòng (§5) | `src/scene/landmarks/{index,layout,led-config,led-dots,led-flicker,led-sign}.ts`; sửa `src/scene/world.ts`, `src/main.ts`, `src/debug/debug-api.ts`, `src/content.ts`, `src/types.ts`, `src/loader.ts`; `tests/unit/{landmark-layout,landmark-kit,led-dots,led-flicker}.spec.ts`; `tests/e2e/{landmarks,landmarks-compare}.spec.ts` và các spec e2e sẵn có nếu phải nới ngân sách; `docs/plans/11-testing.md`; `docs/plans/16-notes/framework.md`; `docs/screenshots/landmark-ring-*.png` |
| **B1** | Thăng Long Capital (§6) | `src/scene/landmarks/thang-long-capital.ts`, `tests/unit/landmark-thang-long-capital.spec.ts`, `docs/plans/16-notes/thang-long-capital.md`, `docs/screenshots/landmark-thang-long-capital-*.png` |
| **B2** | ĐH FPT (§7) | như B1 với slug `fpt-university` |
| **B3** | ĐH Công đoàn (§8) | như B1 với slug `dai-hoc-cong-doan` |
| **C1** | Tây Hồ River View (§9) | như B1 với slug `tay-ho-riverview` |
| **C2** | Căn phòng homestay (§10) | như B1 với slug `homestay` |

Quy tắc chung:

1. **Không ai sửa `kit.ts` trong giai đoạn song song.** Thiếu primitive thì viết hàm phụ ngay trong file builder của mình (dùng `kit.tri` / `kit.quad`). Nếu thấy bug trong kit: ghi vào file notes của mình, tự né trong file builder, track A sửa sau khi gộp.
2. Builder **không** đụng `world.ts`, `main.ts`, `content.ts`, plan này hay bất kỳ file nào ngoài cột bên phải. Ghi chú implement viết vào `docs/plans/16-notes/<slug>.md`; điều phối viên gom về mục "Ghi chú implement" sau.
3. Track A không chờ builder: registry tự dùng khối tạm cho slug chưa có file (§5.2). Builder không chờ A: dùng harness tạm (§4.6).
4. Thứ tự gộp tuỳ ý. Sau khi gộp đủ 6 nhánh, track A chạy vòng tích hợp (§5.9): `npm run check`, `npm run e2e`, spec đối chiếu ảnh, cân sáng chung.
5. Commit nhỏ, tiếng Anh: `feat: add <name> landmark (plan 16)`, `test: …`.


---

## 4. Hợp đồng chung (mọi agent đọc)

### 4.1 Quy ước

- **Một vật thể = một file = một hàm.** `src/scene/landmarks/<slug>.ts` export đúng 4 thứ: `SLUG`, `TRIANGLE_BUDGET`, `SIGNATURE`, `build` (kiểu `LandmarkModule` trong kit). `build(opts)` là hàm đồng bộ, thuần, tất định: cùng tham số thì ra cùng hình. Không đọc DOM ngoài canvas của kit, không `Math.random()` (dùng `kit.random`), không tải gì.
- **Khung toạ độ:** xem §2.2. `kit.push(x, y, z, yawDeg)` mở khung con (tịnh tiến rồi xoay quanh Y, độ, ngược chiều kim đồng hồ khi nhìn từ trên); `kit.pop()` đóng lại. Yaw âm làm mặt trước của khối quay sang trái (về −X).
- **Màu** là chuỗi hex sRGB lấy từ ảnh. Kit tự "nướng" sáng tối theo hướng mặt (mặt trước 1.0, mái 1.05, hông 0.78, lưng 0.68), builder không tự làm tối màu.
- **`glow`** là độ tự phát sáng, tính bằng bội số của màu mặt đó: cửa sổ sáng 1.0, biển hiệu 0.6–0.9, dải LED 1.4, bóng đèn 1.6. Vật phát sáng nên đặt `shade: false`. Tỉ lệ cửa sổ sáng 0.3–0.45; đừng bật hết, trông sẽ như ban ngày.
- **`kit.detail(() => { … })`**: hình học trong khối này là "chi tiết" (cây, đèn, lan can, chậu cây) và bị bỏ trên tier `low`. Phần còn lại (khối nhà, cửa sổ, biển hiệu, mọi đặc điểm trong checklist) phải nằm ngoài `detail`. Mục tiêu: `coreTriangles ≥ 60 %` tổng.
- **Chữ** dùng `kit.text()`: tiếng Việt có dấu chạy tốt (đã thử "Tên địa điểm"), chữ tự co cho vừa khung. Không `bg` thì chỉ có nét chữ (chữ đứng rời, alpha-test); có `bg` thì là tấm biển đặc. Mỗi vật thể có một tấm canvas 1024×256: tổng chiều cao các dòng chữ phải vừa trong đó, kit sẽ `console.warn` nếu tràn.
- **Ụ tuyết và biển tên do kit tự thêm trong `finish()`**; builder không vẽ lại. Biển tên cắm ở chân ụ tại `x = plateX` (tham số thứ ba của `finish`), nội dung do track A truyền qua `opts.label`.
- Mặt chỉ có một phía (`FrontSide`). Đỉnh của `quad`/`tri` đi ngược chiều kim đồng hồ khi nhìn từ phía trước mặt. Vật mỏng cần thấy hai phía (lá cờ) thì vẽ hai mặt.
- Không thêm `Mesh`, đèn, texture, material riêng. `checkLandmark` sẽ báo lỗi nếu group có hơn một `Mesh`.

### 4.2 API của kit (tóm tắt; chữ ký đầy đủ ở §4.3)

| Lời gọi | Tạo ra | Tam giác |
|---------|--------|----------|
| `new LandmarkKit(seed, lift)` | bộ dựng; `lift` = chiều cao đồi tuyết thêm vào (0–3) | – |
| `box(x0, x1, y0, y1, z0, z1, color, { top, faces, glow, shade })` | hộp; mặc định không có đáy; `top` = màu mái (ví dụ `LANDMARK_SNOW`) | 2 mỗi mặt |
| `quad(a, b, c, d, color, o)` / `tri(a, b, c, color, o)` | tứ giác / tam giác tự do | 2 / 1 |
| `prism(cx, cz, y0, y1, r0, r1, sides, color, { from, to, cap, top })` | trụ, nón, cung trụ (0° = +Z, 90° = +X) | 2 mỗi cạnh, +1 nếu có nắp |
| `blob(cx, cy, cz, r, color, { sides, top })` | khối cầu low-poly: tán cây, bụi, bóng đèn | 4 × `sides` (mặc định 20) |
| `windows({ origin, right, cols, rows, cellW, cellH, winW, winH, dark, lit, litRatio, glow, skip })` | lưới cửa sổ, một phần sáng theo seed | 2 mỗi ô được vẽ |
| `text(str, { center, width, height, color, bg, stroke, right, up, glow, resolution })` | decal chữ | 2 |
| `push(x, y, z, yawDeg)` / `pop()` | khung con | – |
| `detail(fn)` | đánh dấu chi tiết bỏ trên tier low | – |
| `finish(name, opts, plateX)` | thêm ụ tuyết (84) + biển tên (16), trả về `LandmarkBuild` | 84 (+16) |
| `checkLandmark(build, budget)` | danh sách vi phạm hợp đồng (rỗng = đạt) | – |
| `landmarkUniforms`, `setLandmarkTier(tier)` | uniform dùng chung: `uSelfLight` 0.30 (low 0.38), `uGlow` 1 (low 1.25), `uFogScale` 0.45 | – |

Material (`createLandmarkMaterial`) là `MeshLambertMaterial` + vertex color + tấm chữ, vá bằng `onBeforeCompile`: cộng `diffuse × (uSelfLight + aGlow × uGlow)` vào phần phát sáng (scene chỉ có đèn bán cầu mờ) và nhân hệ số fog với `uFogScale`. Cả 5 công trình dùng chung một shader program (`customProgramCacheKey = 'landmark-v1'`).

### 4.3 `src/scene/landmarks/kit.ts` (chép nguyên văn, không sửa)

```ts
/**
 * Landmark kit (plan 16): the ONE shared helper of the background landmarks.
 *
 * FROZEN CONTRACT. This file is copied verbatim from docs/plans/16-background-landmarks.md (§4) and
 * must stay byte-identical in every worktree until the six tracks are merged.
 *
 * Local frame of a landmark: +X = right as seen from the tree, +Y = up, +Z = towards the tree.
 * While building, y = 0 is the TOP of the snowy mound (the kit lifts everything by
 * LANDMARK_MOUND_HEIGHT + lift). In the finished group, y = 0 is the ground. 1 unit = 1 scene metre.
 * One landmark = one Mesh = one draw call: non-indexed flat triangles with baked vertex colours.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshLambertMaterial,
  SRGBColorSpace,
} from 'three';
import type { PerfTier } from '@/types';

export type Vec3 = readonly [number, number, number];

/** Ring order after the LED sign (owner decision, 2026-12-22). */
export const LANDMARK_SLUGS = [
  'thang-long-capital',
  'fpt-university',
  'dai-hoc-cong-doan',
  'tay-ho-riverview',
  'homestay',
] as const;
export type LandmarkSlug = (typeof LANDMARK_SLUGS)[number];

export interface LandmarkBuildOptions {
  tier: PerfTier;
  /** Name-plate text ('\n' starts a second line). null or '' = no plate. */
  label?: string | null;
}

export interface LandmarkBuild {
  /** Origin on the ground at the centre of the mound; local +Z faces the tree. */
  group: Group;
  /** Height of the mound top above the ground: LANDMARK_MOUND_HEIGHT + lift. */
  baseHeight: number;
  /** Triangles drawn on high/mid tier (core + detail). */
  triangles: number;
  /** Triangles drawn on low tier (core only). */
  coreTriangles: number;
  setTier(tier: PerfTier): void;
  /** Optional per-frame hook; it must not allocate. Static landmarks omit it. */
  update?(time: number): void;
  dispose(): void;
}

export type LandmarkBuilder = (opts: LandmarkBuildOptions) => LandmarkBuild;

/** What every `src/scene/landmarks/<slug>.ts` exports. */
export interface LandmarkModule {
  SLUG: LandmarkSlug;
  TRIANGLE_BUDGET: number;
  /** Signature features, same order as the checklist of that landmark in plan 16. */
  SIGNATURE: readonly string[];
  build: LandmarkBuilder;
}

export const LANDMARK_MOUND_HEIGHT = 0.55;
/** Triangles the kit adds in finish(): the mound always, the plate when a label is given. */
export const LANDMARK_MOUND_TRIANGLES = 84;
export const LANDMARK_PLATE_TRIANGLES = 16;
/** Geometry above the mound must stay inside |x| <= HALF_WIDTH, |z| <= PAD_B. */
export const LANDMARK_HALF_WIDTH = 3.6;
/** Highest point allowed, measured from the GROUND (so a landmark may be MAX_TOP - baseHeight tall). */
export const LANDMARK_MAX_TOP = 6.75;
/** The mound top is the superellipse (|x| / PAD_A)^4 + (|z| / PAD_B)^4 <= 1. */
export const LANDMARK_PAD_A = 4.0;
export const LANDMARK_PAD_B = 1.95;
export const LANDMARK_SNOW = '#e8efff';
export const LANDMARK_SNOW_SHADE = '#c3d0ee';
export const LANDMARK_FONT = '"Be Vietnam Pro", "Segoe UI", Roboto, Arial, sans-serif';
export const LANDMARK_SHEET_W = 1024;
export const LANDMARK_SHEET_H = 256;

/** Shared by every landmark material; track A may drive them (tier, isolation "daylight" view). */
export const landmarkUniforms = {
  uSelfLight: { value: 0.3 },
  uGlow: { value: 1 },
  uFogScale: { value: 0.45 },
};

export function setLandmarkTier(tier: PerfTier): void {
  landmarkUniforms.uSelfLight.value = tier === 'low' ? 0.38 : 0.3;
  landmarkUniforms.uGlow.value = tier === 'low' ? 1.25 : 1;
}

export function insideLandmarkPad(x: number, z: number, tolerance = 1e-6): boolean {
  return (Math.abs(x) / LANDMARK_PAD_A) ** 4 + (Math.abs(z) / LANDMARK_PAD_B) ** 4 <= 1 + tolerance;
}

export interface FaceOptions {
  /** Self-emission as a multiple of the face colour (lit windows, signs, lamps). Default 0. */
  glow?: number;
  /** false = skip the baked directional shade (decals, light sources). Default true. */
  shade?: boolean;
}

export interface BoxOptions extends FaceOptions {
  /** Colour of the +Y face, e.g. LANDMARK_SNOW for a snow-capped roof. Default: the box colour. */
  top?: string;
  /** Faces to emit: x/X = left/right, y/Y = bottom/top, z/Z = back/front. Default 'xXYzZ'. */
  faces?: string;
}

export interface PrismOptions extends FaceOptions {
  /** Arc in degrees: 0 = +Z (towards the tree), 90 = +X, 270 = -X. Default 0..360. */
  from?: number;
  to?: number;
  /** Emit the top cap (ignored when r1 = 0). Default true. */
  cap?: boolean;
  /** Colour of the top cap. Default: the prism colour. */
  top?: string;
}

export interface BlobOptions extends FaceOptions {
  /** Sides of the blob. Default 5 (20 triangles). */
  sides?: number;
  /** Colour of the top fan, e.g. LANDMARK_SNOW. Default: the blob colour. */
  top?: string;
}

export interface WindowOptions {
  /** Bottom-left corner of the grid as seen from the front of the wall. */
  origin: Vec3;
  /** Unit vector along the wall, left to right when looking at it. Default +X (wall faces +Z). */
  right?: Vec3;
  cols: number;
  rows: number;
  /** Cell pitch and window size in metres. */
  cellW: number;
  cellH: number;
  winW: number;
  winH: number;
  /** Colour of unlit glass; null = emit lit windows only (saves triangles). */
  dark: string | null;
  /** Colour(s) of lit windows. Default '#ffd58a'. */
  lit?: string | readonly string[];
  /** Share of lit windows, 0..1, deterministic from the kit seed. Default 0.35. */
  litRatio?: number;
  /** Glow of lit windows. Default 1. */
  glow?: number;
  /** Return true to leave the cell (col, row) empty; row 0 is the bottom row. */
  skip?: (col: number, row: number) => boolean;
  /** Offset out of the wall against z-fighting. Default 0.012. */
  lift?: number;
}

export interface TextOptions extends FaceOptions {
  /** Centre of the decal and its size in metres. */
  center: Vec3;
  width: number;
  height: number;
  /** Text colour. Without `bg` only the glyphs are visible (alpha-tested, free-standing letters). */
  color: string;
  /** Opaque panel colour behind the text. */
  bg?: string;
  /** Outline colour of the glyphs. */
  stroke?: string;
  /** Default +X / +Y (a wall facing the tree). Use up = [0, 0, -1] to lay text flat on the ground. */
  right?: Vec3;
  up?: Vec3;
  /** CSS font family list and weight. Default LANDMARK_FONT, 600. */
  font?: string;
  weight?: number;
  /** Sheet pixels per metre of decal width. Default 160. */
  resolution?: number;
  /** Offset along the decal normal against z-fighting. Default 0.015. */
  lift?: number;
}

type Uv3 = readonly [number, number, number, number, number, number];

interface Frame {
  x: number;
  y: number;
  z: number;
  cos: number;
  sin: number;
}

interface Bucket {
  pos: number[];
  nor: number[];
  col: number[];
  uv: number[];
  glow: number[];
}

const DEG = Math.PI / 180;
const X_AXIS: Vec3 = [1, 0, 0];
const Y_AXIS: Vec3 = [0, 1, 0];
const WHITE_U = 4 / LANDMARK_SHEET_W;
const WHITE_V = 1 - 4 / LANDMARK_SHEET_H;
const WHITE: Uv3 = [WHITE_U, WHITE_V, WHITE_U, WHITE_V, WHITE_U, WHITE_V];

const bucket = (): Bucket => ({ pos: [], nor: [], col: [], uv: [], glow: [] });

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Lambert + vertex colours + optional text sheet, patched with: a self-light term (the scene has
 * only a dim hemisphere light), a per-vertex glow (attribute `aGlow`) and a reduced fog.
 */
export function createLandmarkMaterial(map: CanvasTexture | null): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, map, alphaTest: 0.4 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, landmarkUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aGlow;\nvarying float vGlow;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vGlow;\nuniform float uSelfLight;\nuniform float uGlow;\nuniform float uFogScale;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (uSelfLight + vGlow * uGlow);',
      )
      .replace(
        '#include <fog_fragment>',
        '#if defined( USE_FOG ) && !defined( FOG_EXP2 )\ngl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, vFogDepth ) * uFogScale );\n#endif',
      );
  };
  material.customProgramCacheKey = () => 'landmark-v1';
  return material;
}

export class LandmarkKit {
  /** Deterministic random in [0, 1): the same seed gives the same landmark on every load. */
  readonly random: () => number;
  private readonly core = bucket();
  private readonly extra = bucket();
  private target: Bucket;
  private readonly frames: Frame[] = [];
  private frame: Frame;
  private readonly lift: number;
  private readonly base: number;
  private readonly tmp = new Color();
  private readonly canvas: HTMLCanvasElement | null = null;
  private readonly ctx: CanvasRenderingContext2D | null = null;
  private shelfX = 16;
  private shelfY = 0;
  private shelfH = 12;

  /**
   * @param seed  Seed of `random` and of the lit-window pattern.
   * @param lift  Extra height of the snowy hill (0..3 m). Low, wide landmarks use it to rise above
   *              the lower half of the tree, which hides the centre of the ring from the camera.
   */
  constructor(seed = 1, lift = 0) {
    this.random = mulberry32(seed);
    this.target = this.core;
    this.lift = Math.min(3, Math.max(0, lift));
    this.base = LANDMARK_MOUND_HEIGHT + this.lift;
    this.frame = this.rootFrame();
    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = LANDMARK_SHEET_W;
      this.canvas.height = LANDMARK_SHEET_H;
      this.ctx = this.canvas.getContext('2d');
      if (this.ctx) {
        // Texel block sampled by every face that has no text.
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillRect(0, 0, 12, 12);
      }
    }
  }

  /** Enter a child frame: translate, then rotate about +Y (degrees, counter-clockwise from above). */
  push(x: number, y: number, z: number, yawDeg = 0): this {
    const f = this.frame;
    const c = Math.cos(yawDeg * DEG);
    const s = Math.sin(yawDeg * DEG);
    this.frames.push(f);
    this.frame = {
      x: f.x + x * f.cos + z * f.sin,
      y: f.y + y,
      z: f.z - x * f.sin + z * f.cos,
      cos: f.cos * c - f.sin * s,
      sin: f.sin * c + f.cos * s,
    };
    return this;
  }

  pop(): this {
    const f = this.frames.pop();
    if (f) this.frame = f;
    return this;
  }

  /** Geometry emitted inside `fn` is "detail": it is not drawn on the low tier. */
  detail(fn: () => void): this {
    const previous = this.target;
    this.target = this.extra;
    fn();
    this.target = previous;
    return this;
  }

  /** Triangle a, b, c counter-clockwise when seen from its front. */
  tri(a: Vec3, b: Vec3, c: Vec3, color: string, o: FaceOptions = {}): this {
    this.put(a, b, c, color, o, WHITE);
    return this;
  }

  /** Quad a, b, c, d counter-clockwise when seen from its front. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: string, o: FaceOptions = {}): this {
    this.put(a, b, c, color, o, WHITE);
    this.put(a, c, d, color, o, WHITE);
    return this;
  }

  /** Axis-aligned box (in the current frame). 2 triangles per face, no bottom by default. */
  box(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    color: string,
    o: BoxOptions = {},
  ): this {
    const faces = o.faces ?? 'xXYzZ';
    if (faces.includes('Z'))
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, o);
    if (faces.includes('z'))
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, o);
    if (faces.includes('X'))
      this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, o);
    if (faces.includes('x'))
      this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, o);
    if (faces.includes('Y'))
      this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], o.top ?? color, o);
    if (faces.includes('y'))
      this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, o);
    return this;
  }

  /**
   * N-gon frustum around the vertical axis (cx, cz): cylinder (r0 = r1), cone (r1 = 0), or an arc
   * of one (`from`/`to`). 2 triangles per side, +1 per side for the top cap.
   */
  prism(
    cx: number,
    cz: number,
    y0: number,
    y1: number,
    r0: number,
    r1: number,
    sides: number,
    color: string,
    o: PrismOptions = {},
  ): this {
    const from = (o.from ?? 0) * DEG;
    const step = (((o.to ?? 360) - (o.from ?? 0)) * DEG) / sides;
    const at = (i: number, r: number, y: number): Vec3 => [
      cx + r * Math.sin(from + i * step),
      y,
      cz + r * Math.cos(from + i * step),
    ];
    for (let i = 0; i < sides; i++) {
      const a = at(i, r0, y0);
      const b = at(i + 1, r0, y0);
      const c = at(i + 1, r1, y1);
      const d = at(i, r1, y1);
      this.put(a, b, c, color, o, WHITE);
      this.put(a, c, d, color, o, WHITE);
      if (r1 > 0 && o.cap !== false) this.put([cx, y1, cz], d, c, o.top ?? color, o, WHITE);
    }
    return this;
  }

  /** Low-poly faceted ball centred on (cx, cy, cz): tree crowns, bushes, lamp globes. */
  blob(cx: number, cy: number, cz: number, r: number, color: string, o: BlobOptions = {}): this {
    const n = o.sides ?? 5;
    const side: PrismOptions = { glow: o.glow, shade: o.shade, cap: false };
    this.prism(cx, cz, cy - 0.8 * r, cy - 0.2 * r, 0, r, n, color, side);
    this.prism(cx, cz, cy - 0.2 * r, cy + 0.4 * r, r, 0.8 * r, n, color, side);
    this.prism(cx, cz, cy + 0.4 * r, cy + r, 0.8 * r, 0, n, o.top ?? color, side);
    return this;
  }

  /** Grid of window quads on a vertical wall; a deterministic share of them is lit and glows. */
  windows(o: WindowOptions): this {
    const r = o.right ?? X_AXIS;
    const lift = o.lift ?? 0.012;
    const nx = -r[2] * lift;
    const nz = r[0] * lift;
    const lit = typeof o.lit === 'string' ? [o.lit] : (o.lit ?? []);
    const ratio = o.litRatio ?? 0.35;
    const glow = o.glow ?? 1;
    const dark = o.dark;
    for (let row = 0; row < o.rows; row++) {
      for (let col = 0; col < o.cols; col++) {
        const on = this.random() < ratio;
        const color = lit[Math.floor(this.random() * lit.length)] ?? '#ffd58a';
        if (o.skip?.(col, row)) continue;
        const s = col * o.cellW + (o.cellW - o.winW) / 2;
        const t = o.origin[1] + row * o.cellH + (o.cellH - o.winH) / 2;
        const at = (ds: number, dt: number): Vec3 => [
          o.origin[0] + r[0] * (s + ds) + nx,
          t + dt,
          o.origin[2] + r[2] * (s + ds) + nz,
        ];
        const a = at(0, 0);
        const b = at(o.winW, 0);
        const c = at(o.winW, o.winH);
        const d = at(0, o.winH);
        if (on) this.quad(a, b, c, d, color, { glow, shade: false });
        else if (dark !== null) this.quad(a, b, c, d, dark);
      }
    }
    return this;
  }

  /**
   * Text decal (2 triangles) drawn into this landmark's canvas sheet. Vietnamese is fine: the text
   * is NFC-normalised and auto-fitted. '\n' starts a new line. Call it AFTER fonts are ready
   * (track A guarantees this for builders). Without a canvas (unit tests) it emits a flat panel.
   */
  text(str: string, o: TextOptions): this {
    const r = o.right ?? X_AXIS;
    const u = o.up ?? Y_AXIS;
    const lift = o.lift ?? 0.015;
    const nx = (r[1] * u[2] - r[2] * u[1]) * lift;
    const ny = (r[2] * u[0] - r[0] * u[2]) * lift;
    const nz = (r[0] * u[1] - r[1] * u[0]) * lift;
    const at = (s: number, t: number): Vec3 => [
      o.center[0] + r[0] * s + u[0] * t + nx,
      o.center[1] + r[1] * s + u[1] * t + ny,
      o.center[2] + r[2] * s + u[2] * t + nz,
    ];
    const hw = o.width / 2;
    const hh = o.height / 2;
    const a = at(-hw, -hh);
    const b = at(hw, -hh);
    const c = at(hw, hh);
    const d = at(-hw, hh);
    const face: FaceOptions = { glow: o.glow, shade: false };
    const rect = this.draw(str, o);
    if (!rect) return this.quad(a, b, c, d, o.bg ?? o.color, face);
    const [u0, v0, u1, v1] = rect;
    this.put(a, b, c, '#ffffff', face, [u0, v0, u1, v0, u1, v1]);
    this.put(a, c, d, '#ffffff', face, [u0, v0, u1, v1, u0, v1]);
    return this;
  }

  /**
   * Adds the snowy mound and (when `opts.label` is set) the name plate at x = plateX, then builds
   * the single mesh. Call it exactly once, last.
   */
  finish(name: string, opts: LandmarkBuildOptions, plateX = -2.75): LandmarkBuild {
    this.frames.length = 0;
    this.frame = this.rootFrame();
    this.target = this.core;
    this.mound();
    if (opts.label) this.plate(opts.label, plateX);

    const { core, extra } = this;
    const attribute = (key: keyof Bucket, size: number): BufferAttribute =>
      new BufferAttribute(new Float32Array([...core[key], ...extra[key]]), size);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', attribute('pos', 3));
    geometry.setAttribute('normal', attribute('nor', 3));
    geometry.setAttribute('color', attribute('col', 3));
    geometry.setAttribute('uv', attribute('uv', 2));
    geometry.setAttribute('aGlow', attribute('glow', 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    let texture: CanvasTexture | null = null;
    if (this.canvas) {
      texture = new CanvasTexture(this.canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
    }
    const material = createLandmarkMaterial(texture);
    const mesh = new Mesh(geometry, material);
    mesh.name = `${name}:mesh`;
    const group = new Group();
    group.name = name;
    group.add(mesh);

    const coreVertices = core.pos.length / 3;
    const allVertices = coreVertices + extra.pos.length / 3;
    const setTier = (tier: PerfTier): void => {
      setLandmarkTier(tier);
      geometry.setDrawRange(0, tier === 'low' ? coreVertices : allVertices);
    };
    setTier(opts.tier);

    return {
      group,
      baseHeight: this.base,
      triangles: allVertices / 3,
      coreTriangles: coreVertices / 3,
      setTier,
      dispose: () => {
        geometry.dispose();
        material.dispose();
        texture?.dispose();
      },
    };
  }

  private rootFrame(): Frame {
    return { x: 0, y: this.base, z: 0, cos: 1, sin: 0 };
  }

  private put(a: Vec3, b: Vec3, c: Vec3, color: string, o: FaceOptions, uv: Uv3): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-10) return; // Degenerate (e.g. the tip of a cone): skip.

    const f = this.frame;
    const wx = (nx * f.cos + nz * f.sin) / length;
    const wy = ny / length;
    const wz = (-nx * f.sin + nz * f.cos) / length;
    // Baked "key light from the tree": front 1.0, top 1.05, sides 0.78, back 0.68.
    const shade =
      o.shade === false ? 1 : 0.84 + 0.16 * wz + 0.21 * Math.max(0, wy) - 0.06 * Math.abs(wx);
    const rgb = this.tmp.set(color);
    const glow = o.glow ?? 0;
    const t = this.target;
    const points = [a, b, c] as const;
    for (let i = 0; i < 3; i++) {
      const p = points[i] ?? a;
      t.pos.push(f.x + p[0] * f.cos + p[2] * f.sin, f.y + p[1], f.z - p[0] * f.sin + p[2] * f.cos);
      t.nor.push(wx, wy, wz);
      t.col.push(rgb.r * shade, rgb.g * shade, rgb.b * shade);
      t.uv.push(uv[i * 2] ?? WHITE_U, uv[i * 2 + 1] ?? WHITE_V);
      t.glow.push(glow);
    }
  }

  /** Reserve a rectangle of the sheet, draw the text, return its UV rect [u0, v0, u1, v1]. */
  private draw(str: string, o: TextOptions): readonly [number, number, number, number] | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    const w = Math.min(LANDMARK_SHEET_W - 8, Math.round(o.width * (o.resolution ?? 160)));
    const h = Math.max(8, Math.round((w * o.height) / o.width));
    if (this.shelfX + w + 4 > LANDMARK_SHEET_W) {
      this.shelfX = 0;
      this.shelfY += this.shelfH + 4;
      this.shelfH = 0;
    }
    if (this.shelfY + h > LANDMARK_SHEET_H) {
      console.warn(`[landmark] text sheet is full; "${str}" is drawn as a flat panel`);
      return null;
    }
    const x = this.shelfX;
    const y = this.shelfY;
    this.shelfX += w + 4;
    this.shelfH = Math.max(this.shelfH, h);

    if (o.bg) {
      ctx.fillStyle = o.bg;
      ctx.fillRect(x, y, w, h);
    }
    const lines = str.normalize('NFC').split('\n');
    const family = o.font ?? LANDMARK_FONT;
    const weight = o.weight ?? 600;
    let size = h / (lines.length * 1.45);
    ctx.font = `${weight} ${size}px ${family}`;
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest > w * 0.94) size *= (w * 0.94) / widest;
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    lines.forEach((line, i) => {
      const cy = y + (h * (i + 0.5)) / lines.length + size * 0.04;
      if (o.stroke) {
        ctx.strokeStyle = o.stroke;
        ctx.lineWidth = size * 0.12;
        ctx.strokeText(line, x + w / 2, cy);
      }
      ctx.fillStyle = o.color;
      ctx.fillText(line, x + w / 2, cy);
    });
    return [
      x / LANDMARK_SHEET_W,
      1 - (y + h) / LANDMARK_SHEET_H,
      (x + w) / LANDMARK_SHEET_W,
      1 - y / LANDMARK_SHEET_H,
    ];
  }

  /** Snowy mound: flat superellipse top at y = 0, skirt down to the ground (84 triangles). */
  private mound(): void {
    const n = 28;
    const growA = 0.4 + 0.15 * this.lift;
    const growB = 0.4 + 0.45 * this.lift;
    const ring = (i: number, grow: number, y: number): Vec3 => {
      const t = (i / n) * Math.PI * 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      return [
        (LANDMARK_PAD_A + grow * growA) * Math.sign(c) * Math.sqrt(Math.abs(c)),
        y,
        (LANDMARK_PAD_B + grow * growB) * Math.sign(s) * Math.sqrt(Math.abs(s)),
      ];
    };
    for (let i = 0; i < n; i++) {
      const t0 = ring(i, 0, 0);
      const t1 = ring(i + 1, 0, 0);
      const b0 = ring(i, 1, -this.base);
      const b1 = ring(i + 1, 1, -this.base);
      this.put([0, 0, 0], t1, t0, LANDMARK_SNOW, {}, WHITE);
      this.put(b1, b0, t0, LANDMARK_SNOW_SHADE, {}, WHITE);
      this.put(b1, t0, t1, LANDMARK_SNOW_SHADE, {}, WHITE);
    }
  }

  /** Wooden name plate stuck in the snow at the foot of the mound, with a snow cap (16 triangles). */
  private plate(label: string, x: number): void {
    const y0 = 0.05 - this.base;
    const y1 = y0 + 0.62;
    const footA = LANDMARK_PAD_A + 0.4 + 0.15 * this.lift;
    const footB = LANDMARK_PAD_B + 0.4 + 0.45 * this.lift;
    const z = footB * Math.max(0, 1 - (Math.abs(x) / footA) ** 4) ** 0.25 + 0.06;
    this.box(x - 0.7, x + 0.7, y0, y1, z - 0.06, z, '#5a3d2b', { faces: 'xXZ' });
    this.box(x - 0.74, x + 0.74, y1, y1 + 0.05, z - 0.09, z + 0.03, LANDMARK_SNOW, {
      faces: 'xXYZ',
    });
    this.text(label, {
      center: [x, (y0 + y1) / 2, z],
      width: 1.3,
      height: 0.54,
      color: '#ffe9c4',
      glow: 0.6,
    });
  }
}

/**
 * Sanity rules shared by every landmark unit test and by the debug API.
 * Returns the list of problems; an empty list means the landmark respects the contract.
 */
export function checkLandmark(build: LandmarkBuild, maxTriangles: number): string[] {
  const problems = new Set<string>();
  const mesh = build.group.children[0];
  if (build.group.children.length !== 1 || !(mesh instanceof Mesh)) {
    return ['the group must contain exactly one Mesh (one draw call)'];
  }
  if (build.triangles > maxTriangles) {
    problems.add(`triangles ${build.triangles} > budget ${maxTriangles}`);
  }
  if (build.coreTriangles > build.triangles || build.coreTriangles < LANDMARK_MOUND_TRIANGLES) {
    problems.add(`coreTriangles ${build.coreTriangles} is out of range`);
  }
  const position = (mesh.geometry as BufferGeometry).getAttribute('position');
  const top = build.baseHeight;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    if (!Number.isFinite(x + y + z)) {
      problems.add('a vertex is not finite');
      continue;
    }
    if (y < -1e-4) problems.add('geometry below the ground (y < 0)');
    if (y > LANDMARK_MAX_TOP + 1e-4) problems.add('geometry above LANDMARK_MAX_TOP');
    const plateZone = z > LANDMARK_PAD_B + 0.2 && y < 0.8;
    if (plateZone) continue;
    if (
      y > top + 0.2 &&
      (Math.abs(x) > LANDMARK_HALF_WIDTH + 1e-4 || Math.abs(z) > LANDMARK_PAD_B)
    ) {
      problems.add('geometry outside the envelope (|x| <= 3.6, |z| <= 1.95)');
    }
    if (y >= top - 1e-4 && y <= top + 0.2 && !insideLandmarkPad(x, z, 1e-3)) {
      problems.add('footprint outside the mound top (see insideLandmarkPad)');
    }
  }
  return [...problems];
}
```

### 4.4 Mẫu file builder (đã chạy thật; thay hình học bằng công thức ở mục của bạn)

```ts
import { LANDMARK_SNOW, LandmarkKit, type LandmarkBuilder } from '@/scene/landmarks/kit';

export const SLUG = 'homestay'; // <- your slug (one of LANDMARK_SLUGS)
export const TRIANGLE_BUDGET = 1200; // <- the budget of your section
/** Same strings, same order as the checklist of your section in plan 16. */
export const SIGNATURE: readonly string[] = ['white tower with a dark balcony slot', 'snowy tree'];

const WALL = '#f1f3f5';
const GLASS = '#5b6f86';
/** Extra hill height (0 for towers; 1.5..2.4 for low, wide landmarks). */
const LIFT = 0;

export const build: LandmarkBuilder = (opts) => {
  const kit = new LandmarkKit(0x51a7, LIFT);

  // A 4.5 m tower on the left: body, snow-capped roof, 3 x 8 windows on the front.
  kit.box(-3.2, -1.6, 0, 4.5, -0.6, 0.6, WALL, { top: LANDMARK_SNOW });
  kit.windows({
    origin: [-3.1, 0.4, 0.6],
    cols: 3,
    rows: 8,
    cellW: 0.47,
    cellH: 0.5,
    winW: 0.3,
    winH: 0.32,
    dark: GLASS,
    lit: ['#ffd58a', '#ffe8b8'],
    litRatio: 0.35,
  });

  // A rotated annex: push() = translate then yaw; box coordinates are local to the frame.
  kit.push(2.3, 0, -0.3, -28);
  kit.box(-0.9, 0.9, 0, 2.2, -0.5, 0.5, '#e9a595', { top: LANDMARK_SNOW });
  kit.text('RIVERVIEW', {
    center: [0, 2.45, 0.5],
    width: 1.5,
    height: 0.34,
    color: '#e02b35',
    glow: 0.8,
  });
  kit.pop();

  // Decoration that the low tier drops: a tree (trunk + crown) and a lamp.
  kit.detail(() => {
    kit.prism(0.6, 1.2, 0, 0.5, 0.06, 0.05, 5, '#6b4a34', { cap: false });
    kit.blob(0.6, 0.95, 1.2, 0.45, '#2f6f3e', { top: LANDMARK_SNOW });
    kit.blob(1.6, 0.9, 1.3, 0.09, '#fff1d6', { glow: 1.6, shade: false, sides: 4 });
  });

  return kit.finish(`landmark:${SLUG}`, opts, -2.75);
};
```

### 4.5 Mẫu unit test `tests/unit/landmark-<slug>.spec.ts`

Sửa đường dẫn import thành file của bạn, rồi thêm các `expect` riêng ghi ở mục của bạn. Vitest chạy môi trường `node` (không có canvas): kit khi đó vẽ chữ thành tấm phẳng nên số tam giác vẫn đúng.

```ts
import { describe, expect, it } from 'vitest';
import { Mesh, type BufferGeometry } from 'three';
import {
  LANDMARK_MAX_TOP,
  LANDMARK_PLATE_TRIANGLES,
  LANDMARK_SLUGS,
  checkLandmark,
} from '@/scene/landmarks/kit';
import { SIGNATURE, SLUG, TRIANGLE_BUDGET, build } from '@/scene/landmarks/example';

describe(`landmark ${SLUG}`, () => {
  it('respects the shared contract on every tier', () => {
    for (const tier of ['high', 'mid', 'low'] as const) {
      const lm = build({ tier, label: 'Dòng một\nDòng hai' });
      expect(checkLandmark(lm, TRIANGLE_BUDGET)).toEqual([]);
      expect(lm.group.name).toBe(`landmark:${SLUG}`);
      lm.dispose();
    }
  });

  it('is one draw call, not pickable, and drops only detail on the low tier', () => {
    const lm = build({ tier: 'high', label: null });
    const mesh = lm.group.children[0] as Mesh<BufferGeometry>;
    expect(lm.group.children).toHaveLength(1);
    expect(mesh.layers.mask).toBe(1); // layer 0 only: never LAYER_PICKABLE
    expect(mesh.geometry.drawRange.count).toBe(lm.triangles * 3);
    lm.setTier('low');
    expect(mesh.geometry.drawRange.count).toBe(lm.coreTriangles * 3);
    expect(lm.coreTriangles).toBeLessThan(lm.triangles);
    expect(lm.coreTriangles).toBeGreaterThan(lm.triangles * 0.6);
    lm.dispose();
  });

  it('is deterministic and the name plate costs a fixed number of triangles', () => {
    const a = build({ tier: 'high', label: null });
    const b = build({ tier: 'high', label: null });
    const c = build({ tier: 'high', label: 'Homestay' });
    const pa = (a.group.children[0] as Mesh<BufferGeometry>).geometry.getAttribute('position');
    const pb = (b.group.children[0] as Mesh<BufferGeometry>).geometry.getAttribute('position');
    expect(Array.from(pa.array)).toEqual(Array.from(pb.array));
    expect(c.triangles - a.triangles).toBe(LANDMARK_PLATE_TRIANGLES);
    for (const lm of [a, b, c]) lm.dispose();
  });

  it('has the height and the glow this landmark is known for', () => {
    const lm = build({ tier: 'high', label: null });
    const geometry = (lm.group.children[0] as Mesh<BufferGeometry>).geometry;
    const box = geometry.boundingBox;
    expect(box).not.toBeNull();
    expect(box?.max.y ?? 0).toBeGreaterThan(4.5); // metres above the ground
    expect(box?.max.y ?? 99).toBeLessThanOrEqual(LANDMARK_MAX_TOP);
    const glow = Array.from(geometry.getAttribute('aGlow').array);
    expect(glow.filter((g) => g > 0).length).toBeGreaterThan(12); // lit windows, signs, lamps
    lm.dispose();
  });

  it('documents its signature features', () => {
    expect(LANDMARK_SLUGS).toContain(SLUG);
    expect(SIGNATURE.length).toBeGreaterThanOrEqual(2);
  });
});
```

### 4.6 Harness tạm cho builder (trước khi track A gộp)

Hai file dưới đây đặt ở **gốc repo, không commit** (bước 0 đã đưa vào `.gitignore`; nếu chưa thì thêm vào `.git/info/exclude`). Sau khi track A gộp, dùng `?debug=1&landmark=<slug>` của app thay cho harness.

`landmark-harness.html` (mở qua `npm run dev`: `http://localhost:5173/landmark-harness.html?slug=<slug>`):

```html
<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <title>landmark harness (temporary, never commit)</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600&display=swap"
    />
    <style>
      html,
      body {
        margin: 0;
        height: 100%;
        background: #0b1026;
      }
      canvas {
        display: block;
      }
    </style>
  </head>
  <body>
    <script type="module">
      import * as THREE from 'three';
      import { checkLandmark, landmarkUniforms } from '/src/scene/landmarks/kit.ts';

      // ?slug=<file name>  &daylight=1  &tier=low  &label=...  &view=photo&az=-25&el=8&dist=11&ty=3
      const q = new URLSearchParams(location.search);
      const slug = q.get('slug') ?? 'homestay';
      const daylight = q.get('daylight') === '1';
      const num = (key, fallback) => (q.has(key) ? Number(q.get(key)) : fallback);
      const mod = await import(/* @vite-ignore */ `/src/scene/landmarks/${slug}.ts`);
      try {
        await document.fonts.load('600 32px "Be Vietnam Pro"', 'ĐẠI HỌC CÔNG ĐOÀN Thăng Tây Hồ');
      } catch {
        // Offline: the kit falls back to a system font.
      }

      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(innerWidth, innerHeight);
      document.body.append(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(daylight ? '#9fc4ee' : '#0b1026');
      scene.add(new THREE.HemisphereLight('#8fb0ff', '#0b1026', 0.7));
      const lm = mod.build({
        tier: q.get('tier') ?? 'high',
        label: q.has('label') ? q.get('label') : 'Tên địa\nđiểm',
      });
      scene.add(lm.group);
      if (daylight) {
        // After build(): finish() applies the tier, which resets the shared uniforms.
        landmarkUniforms.uSelfLight.value = 0.95;
        landmarkUniforms.uFogScale.value = 0;
      }

      const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200);
      if (q.get('view') === 'photo') {
        // Free orbit around the landmark to match the angle of the owner's photo.
        const az = (num('az', -20) * Math.PI) / 180;
        const el = (num('el', 6) * Math.PI) / 180;
        const dist = num('dist', 11);
        const ty = num('ty', 3);
        camera.position.set(
          Math.sin(az) * Math.cos(el) * dist,
          ty + Math.sin(el) * dist,
          Math.cos(az) * Math.cos(el) * dist,
        );
        camera.lookAt(0, ty, 0);
      } else {
        // What the phone sees: the app camera is 10.29 m in front of the tree, the ring 8.5 m behind.
        camera.position.set(0, 2.88, 18.79);
        camera.lookAt(0, 1.85, 8.5);
      }
      renderer.render(scene, camera);
      window.__harness = {
        ready: true,
        triangles: lm.triangles,
        coreTriangles: lm.coreTriangles,
        drawCalls: renderer.info.render.calls,
        problems: checkLandmark(lm, mod.TRIANGLE_BUDGET),
      };
    </script>
  </body>
</html>
```

`landmark-shot.mjs` (chụp ảnh, và ghép cạnh ảnh gốc nếu truyền đường dẫn ảnh):

```js
// TEMPORARY (plan 16), never commit. Needs `npm run dev` running.
// node landmark-shot.mjs <slug> <out.png> [query] [width] [height] [port] [photo]
//   query: e.g. "&daylight=1&view=photo&az=-25&el=8&dist=12&ty=3" or "&tier=low"
//   photo: path of the owner's photo; also writes <out>.pair.png (photo left, render right)
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const [slug, out, query = '', width = '430', height = '739', port = '5173', photo] =
  process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: Number(width), height: Number(height) },
  deviceScaleFactor: 2,
});
page.on('pageerror', (error) => console.log('[pageerror]', error.message));
page.on('console', (message) => {
  if (message.type() === 'error') console.log('[console.error]', message.text());
});
await page.goto(`http://localhost:${port}/landmark-harness.html?slug=${slug}${query}`);
await page.waitForFunction(() => window.__harness?.ready === true, null, { timeout: 30000 });
console.log(JSON.stringify(await page.evaluate(() => window.__harness)));
await page.screenshot({ path: out });
await browser.close();

if (photo) {
  const h = 720;
  const left = await sharp(photo).resize({ height: h }).toBuffer();
  const right = await sharp(out).resize({ height: h }).toBuffer();
  const lw = (await sharp(left).metadata()).width ?? 0;
  const rw = (await sharp(right).metadata()).width ?? 0;
  await sharp({ create: { width: lw + rw + 12, height: h, channels: 3, background: '#000000' } })
    .composite([
      { input: left, left: 0, top: 0 },
      { input: right, left: lw + 12, top: 0 },
    ])
    .png()
    .toFile(out.replace(/\.png$/, '.pair.png'));
}
```

Ba lệnh chụp bắt buộc (ví dụ cho `homestay`; cổng mặc định 5173):

```bash
node landmark-shot.mjs homestay test-results/landmarks/homestay-app.png
node landmark-shot.mjs homestay test-results/landmarks/homestay-low.png "&tier=low"
node landmark-shot.mjs homestay test-results/landmarks/homestay-day.png "&daylight=1&view=photo&az=0&el=6&dist=8&ty=4.3" 900 640 5173 assets/inbox/homestay-lac-long-quan.png
```

- Ảnh thứ nhất là đúng thứ điện thoại thấy (430×739, vật thể cách camera 18.8 m). Nếu ở cỡ này không nhận ra công trình thì chưa đạt, dù nhìn gần có đẹp.
- Ảnh thứ ba sinh thêm `…-day.pair.png` (ảnh gốc bên trái, render bên phải). **File `.pair.png` chứa ảnh của bên thứ ba: không commit, không copy vào `docs/` hay `public/`.** `test-results/` đã nằm trong `.gitignore`.
- `window.__harness.problems` phải là mảng rỗng; `drawCalls` phải là 1.

### 4.7 Định nghĩa "xong" cho một builder

1. `npm run check` xanh (typecheck, lint, unit test gồm spec của mình).
2. Ba ảnh ở §4.6 đã chụp; agent **mở ảnh `.pair.png` bằng công cụ đọc ảnh**, dò từng dòng checklist của mục mình và ghi ✔/✘ kèm một câu nhận xét vào `docs/plans/16-notes/<slug>.md`. Còn dòng ✘ thì sửa mô hình rồi chụp lại. Chỉnh `az/el/dist/ty` cho góc nhìn gần giống ảnh gốc trước khi so.
3. Ghi vào notes: số tam giác (tổng / core), tham số góc chụp đã dùng, mọi chỗ làm khác công thức và lý do.
4. Commit ảnh render thuần (không ghép ảnh gốc) vào `docs/screenshots/landmark-<slug>-app.png` và `-day.png`.

Công thức ở §6–§10 là điểm xuất phát đã tính sẵn cho vừa khung và ngân sách. **Ảnh gốc thắng công thức**: nếu render chưa giống ảnh thì chỉnh kích thước, màu, thêm chi tiết, miễn là `checkLandmark` vẫn rỗng và checklist vẫn đủ.


---

## 5. Track A – khung vòng nền + biển LED

### 5.1 File

| File | Nội dung |
|------|----------|
| `src/scene/landmarks/layout.ts` | Hằng số và hàm thuần ở §2.1 (không import three) |
| `src/scene/landmarks/index.ts` | `createLandmarks()`: registry, đặt vòng, ẩn/hiện, tier, isolate, dispose |
| `src/scene/landmarks/led-config.ts` | Mọi hằng số của biển LED (§5.6) |
| `src/scene/landmarks/led-dots.ts` | Hàm thuần: mặt nạ alpha → danh sách chấm LED |
| `src/scene/landmarks/led-flicker.ts` | Hàm thuần `flickerLevel(t, seed, mild)` |
| `src/scene/landmarks/led-sign.ts` | Canvas chữ → `Points` + `ShaderMaterial` |
| `src/scene/world.ts`, `src/main.ts` | Nối vào world, tick, tier, `setFrontTheta`, tham số URL |
| `src/content.ts`, `src/types.ts` | Nội dung: chữ trên biển, nhãn biển tên |
| `src/debug/debug-api.ts` | `window.__xmas.landmarks` (§5.7) |

### 5.2 Registry và nối vào world

```ts
// index.ts
const modules = import.meta.glob<LandmarkModule>(
  [
    './thang-long-capital.ts',
    './fpt-university.ts',
    './dai-hoc-cong-doan.ts',
    './tay-ho-riverview.ts',
    './homestay.ts',
  ],
  { eager: true },
);

export interface Landmarks {
  group: Group; // con của app.root, rotation.y = frontTheta
  setFrontTheta(theta: number): void;
  update(yaw: number, time: number): void; // gọi mỗi frame từ app.tick; không cấp phát
  setTier(tier: PerfTier): void;
  setReducedMotion(on: boolean): void;
  isolate(id: LandmarkId | null, opts?: { daylight?: boolean }): void;
  debug(): LandmarkDebugEntry[];
  dispose(): void;
}
export function createLandmarks(opts: {
  tier: PerfTier;
  content: BackdropContent;
  shared: SharedUniforms; // uTime, uPointScale sẵn có
  reducedMotion: boolean;
}): Landmarks;
```

- `import.meta.glob` chỉ trả về file **đang tồn tại**, nên track A biên dịch và chạy được khi chưa có builder nào. Slug nào chưa có module thì dùng **khối tạm**: `new LandmarkKit(1).box(-2, 2, 0, 3, -1, 1, '#8a93a6')` rồi `finish('landmark:<slug>', opts)`, đánh dấu `placeholder: true` trong debug. Module có `SLUG` khác tên file thì `console.warn` và coi như thiếu.
- Mỗi ô là một `Group` đặt tại `slotPosition(k)`, `rotation.y = slotRotationY(k)`, `matrixAutoUpdate = false`, chứa `build.group`. Ô 0 chứa biển LED.
- Thứ tự dựng: `await` font (xem §5.6) → dựng biển LED → dựng 5 công trình (đồng bộ, mỗi cái vài ms) → `setTier`. Làm trong lúc màn hình loading còn che. Nếu font về muộn hơn 3 giây thì dựng bằng font dự phòng, rồi dựng lại **một lần** khi `document.fonts.ready` (giống cách thiệp vẽ lại texture).
- `world.ts`: `root.add(landmarks.group)`; `postfx.onTierChange((tier) => landmarks.setTier(tier))`; `app.tick((time) => landmarks.update(rig.yaw, time))`.
- `main.ts`: ngay sau `rig.setDefaultYaw(-card1.theta)` gọi `landmarks.setFrontTheta(card1.theta)`; gọi lại sau `__xmas.reset()`.
- Không thêm object nào vào `LAYER_PICKABLE`. Không đổi `Picker`, `Controller`, `CameraRig`.
- `update()`: với 6 ô, tính `rise` theo §2.4; đổi thì ghi `visible`, `scale.y`, `updateMatrix()`; biển LED nhận `uFade`. Sau đó gọi `sign.update(time)`.
- `setTier`: gọi `build.setTier(tier)` của từng công trình (bỏ `detail` trên low) và `sign.setTier(tier)`.
- `isolate(id, { daylight })` (chỉ cho debug): ẩn cây, quà, thiệp, tuyết rơi và các ô khác; `daylight` đặt `landmarkUniforms.uSelfLight = 0.95`, `uFogScale = 0`, tắt bloom, nền `#9fc4ee`. **Lưu ý:** `build.setTier()` ghi đè `uSelfLight`/`uGlow`, nên phải đặt lại giá trị daylight sau mỗi lần đổi tier. `isolate(null)` khôi phục tất cả.

### 5.3 Nội dung (`src/content.ts`)

```ts
// TODO(owner): sửa chữ trên biển LED và nhãn các địa điểm tại đây.
backdrop: {
  sign: { line1: 'Merry Christmas', line2: 'Nguyệt' }, // line2 mặc định = recipientName
  showLabels: true,
  labels: {
    'thang-long-capital': 'Thăng Long\nCapital',
    'fpt-university': 'Đại học\nFPT',
    'dai-hoc-cong-doan': 'Đại học\nCông đoàn',
    'tay-ho-riverview': 'Tây Hồ\nRiverview',
    homestay: 'Homestay',
  },
},
```

`showLabels: false` thì truyền `label: null` cho mọi builder. Unit test nội dung: đủ 5 nhãn, mỗi nhãn ≤ 2 dòng, mỗi dòng ≤ 11 ký tự (để chữ trên biển tên còn đọc được), chuỗi ở dạng NFC.

### 5.4 Ngân sách hiệu năng của vòng

| Hạng mục | High / Mid | Low |
|----------|------------|-----|
| Draw call thêm vào (tối đa 3 ô hiện) | +3 → tổng ≤ **47** (đang 43) | +3 → tổng ≤ **34** (đang 30) |
| Tam giác dựng sẵn | ≤ 8 600 | như high (chỉ đổi `drawRange`) |
| Tam giác vẽ cùng lúc (3 ô kề nặng nhất) | ≤ 5 500 | ≤ 4 000 |
| Điểm LED | ≤ 4 096 | ≤ 4 096 |
| Texture mới | 5 tấm 1024×256 (≈ 6.7 MB GPU kể cả mipmap) | như high |
| Shader program mới | 2 (`landmark-v1`, biển LED) | 2 |
| Cấp phát mỗi frame | 0 | 0 |

Frustum culling để mặc định (kit đã tính bounding box/sphere). Nếu `tests/e2e/scene.spec.ts` (draw call ≤ 60) hay `tests/e2e/memory.spec.ts` có ngưỡng cứng bị vượt thì nới đúng bằng phần tăng ở bảng này và ghi lý do vào notes.

### 5.5 Biển LED: hình dáng

Một `Points` tên `led-sign` trong ô 0, toạ độ cục bộ của ô (x sang phải khi nhìn từ cây, y từ mặt đất, z = 0). Không có ụ tuyết, không có khung: chỉ là các bóng LED lơ lửng trong đêm.

| Phần | Vị trí (m) | Màu | Cường độ |
|------|-----------|-----|----------|
| Dòng 1 "Merry Christmas" | x ∈ [−3.05, 3.05], đường chân chữ ở y = 6.75 tại giữa, võng xuống hai đầu theo `0.5 · (x / 3.05)²`; cỡ chữ ≈ 0.95 m; đỉnh chữ ≈ 7.9 | `#ffe2a0` (trắng ấm) | 1.25 |
| Dòng 2 tên (`line2`) | khung x ∈ [0.9, 3.5], y ∈ [5.05, 6.3], cỡ chữ ≈ 0.9 m, căn giữa khung | `#ff8f7a` (hồng san hô) | 1.15 |
| Trái tim (viền) | khung x ∈ [−2.9, −1.9], y ∈ [5.2, 6.2] | `#ff6b6b` | 1.45, nhịp đập ±12 % chu kỳ 2.4 s |

Bố cục này đã chiếu thử: trên 430×739, vòm chữ nằm ở y màn hình 32–115 px, đầu phải ở x = 365 px (nút nhạc bắt đầu từ x 376, y ≤ 54: không chạm), tên ở x 259–384 px, y 112–174 px, bên phải ngôi sao. Trên 430×932: vòm 86–179 px, tên 177–246 px. Ở pitch cao nhất (0.35) vòm chữ trượt khỏi mép trên, tên vẫn còn; chấp nhận.

Màu ấm, không neon: không dùng xanh lơ, tím, hồng cánh sen.

### 5.6 Biển LED: cách dựng

1. **Font.** `LED_FONT = '"Dancing Script", "Patrick Hand", "Be Vietnam Pro", cursive'`, đậm 700. Phải nạp đúng subset tiếng Việt: `await document.fonts.load('700 160px "Dancing Script"', 'Merry Christmas Nguyệt')` (truyền cả chuỗi có dấu; gọi không có text chỉ nạp subset Latin). Chuẩn hoá chuỗi về NFC trước khi vẽ.
2. **Vẽ từng ký tự** lên canvas ẩn (cỡ 160 px), lấy vị trí bằng `measureText` cộng dồn, để biết mỗi chấm thuộc ký tự nào. Chỉ số ký tự tính cả khoảng trắng.
3. **Lấy mẫu chấm** (`led-dots.ts`, hàm thuần nhận mặt nạ alpha): lưới so le (hàng lẻ lệch nửa bước), bước `LED_DOT_PITCH = 0.04` m, giữ chấm khi alpha trung bình của ô ≥ `LED_COVERAGE = 0.42`, bỏ chấm trùng (hai ký tự chồng nét). Nếu vượt `LED_MAX_DOTS = 4096` thì tăng bước 10 % và lấy mẫu lại. Dự kiến ≈ 1 300–1 600 chấm.
4. **Uốn vòm**: với chấm của dòng 1, `y -= 0.5 * (x / 3.05) ** 2`. Không xoay ký tự.
5. **Thuộc tính mỗi chấm**: `position`, `aColor` (vec3), `aGroup` (float 0–4: 0 = sáng đều, 1/2/3 = ba ký tự chập chờn, 4 = trái tim).
6. **Material**: `ShaderMaterial` theo đúng pattern điểm của `tree.ts` (kích thước `LED_DOT_SIZE = 0.095` m nhân `shared.uPointScale` chia độ sâu; giữ các include tone mapping và color space như các material điểm sẵn có). `transparent`, `depthWrite: false`, **`NormalBlending`** (không cộng dồn: các chấm chồng nhau không được cháy trắng). Chấm là đĩa mềm: lõi sáng, viền mờ dần. Màu = `aColor × LED_INTENSITY × uLevel[aGroup] × uFade`. Cường độ > 0.85 nên bloom tự bắt trên high/mid.
7. **Tier low** (không có bloom): nhân kích thước chấm 1.15 và nới viền mờ 1.6 lần để giả quầng sáng.
8. **Sương**: biển không dùng fog của scene (chữ phải đọc được), chỉ nhân `uFade`.

### 5.7 Biển LED: hiệu ứng chập điện

`flickerLevel(t, seed, mild)` là hàm thuần, CPU tính 3 giá trị mỗi frame và ghi vào uniform `uLevel[5]` (tính trên CPU thay vì hash trong GLSL để test được và tất định).

- Ký tự chập chờn (`LED_FLICKER`): dòng 1 chỉ số 2 (`r` của "Merry"), dòng 1 chỉ số 11 (`t` của "Christmas"), dòng 2 chỉ số 3 (`y` của "Nguyệt", kiểu nhẹ). Ba seed khác nhau để không đồng pha.
- Thời gian chia thành các khe dài `P` (mỗi ký tự một `P` trong 5.5–7.5 s). Trong khe thứ `i`: 20 % không có gì; còn lại có **một cơn** dài 0.25–0.8 s, bắt đầu trong khoảng `[1.0, P − 1.8]` của khe (nên hai cơn cách nhau ≥ 2 s).
- Trong cơn, mức sáng đổi theo bậc 11 Hz, chọn bằng hash `(seed, i, bậc)`: 45 % mức 1, 30 % mức 0.55, 25 % mức 0.14; mức 0.14 chỉ được xuất hiện ở các bậc có `bậc % 3 === i % 3` (tối đa 3 lần tụt sâu mỗi cơn). 25 % số cơn là kiểu "sụt áp": giữ đều mức 0.35 suốt cơn. Ngay sau cơn có 80 ms vọt lên 1.15, rồi về 1.
- Kiểu nhẹ (`mild`, dùng cho chữ trong tên): các mức là 1 / 0.7 / 0.45, không có mức 0.14.
- Không bao giờ tắt hẳn (`LED_EMBER = 0.14` là sàn), không bao giờ nháy cả biển, không nháy đều kiểu đèn chớp.
- `prefers-reduced-motion`: mọi mức = 1, tim không đập.

### 5.8 Debug API (`window.__xmas.landmarks`, chỉ khi `?debug=1`)

```ts
interface LandmarkDebugEntry {
  id: LandmarkId;
  slot: number;
  faceYaw: number;
  behindness: number;
  rise: number;
  visible: boolean;
  triangles: number; // tổng (high)
  drawnTriangles: number; // theo tier hiện tại; 0 khi ẩn
  placeholder: boolean;
  problems: string[]; // checkLandmark(build, TRIANGLE_BUDGET)
  signature: readonly string[];
}
interface LandmarksDebug {
  list(): LandmarkDebugEntry[];
  /** Xoay rig để vật thể nằm ngay sau cây (cộng độ lệch nếu có). duration 0 = nhảy ngay. Dừng auto-rotate. */
  faceLandmark(id: LandmarkId, opts?: { offsetDeg?: number; duration?: number }): Promise<void>;
  /** Hộp bao trên màn hình (CSS px) của vật thể, null nếu đang ẩn. */
  screenRect(id: LandmarkId): { x: number; y: number; width: number; height: number } | null;
  isolate(id: LandmarkId | null, opts?: { daylight?: boolean }): void;
  sign(): {
    text: string; // 'Merry Christmas Nguyệt'
    dotCount: number;
    fontOk: boolean; // document.fonts.check('700 160px "Dancing Script"', text)
    letters: Array<{
      line: number;
      index: number;
      char: string;
      dots: number;
      group: number;
      bbox: [minX: number, minY: number, maxX: number, maxY: number]; // trước khi uốn vòm
    }>;
  };
  signLevels(): number[]; // uLevel hiện tại, 5 phần tử
  setSignTime(t: number | null): void; // đóng băng đồng hồ chập chờn để test
}
```

`faceObject(name)` sẵn có đưa vật thể ra **trước** camera nên không dùng cho vòng nền. Tham số URL (cần `debug=1`): `?landmark=<id>` gọi `isolate(id)` + `faceLandmark(id, { duration: 0 })` sau khi dựng xong; thêm `&daylight=1` cho chế độ so màu; thêm `&view=photo&az=&el=&dist=&ty=` (cùng ý nghĩa với harness ở §4.6) để đặt camera debug theo góc chụp của ảnh gốc. Cập nhật bảng debug API trong `docs/plans/11-testing.md`.

### 5.9 Test của track A

**Unit (Vitest):**

- `landmark-layout.spec.ts`: `slotAngle`, `slotPosition`, `slotRotationY` (+Z cục bộ chỉ về tâm, +X cục bộ của ô đang chính diện trùng +X thế giới); `faceYaw(k + 1) − faceYaw(k) = 60°`; `behindness = 1` tại `faceYaw`; với mọi yaw (quét 720 bước) có ≤ 3 ô `rise > 0` và ≥ 1 ô `rise = 1`; đổi `frontTheta` không đổi thứ tự.
- `landmark-kit.spec.ts`: số tam giác từng primitive (box 10, prism `2n` + `n`, blob 20, text 2, ụ 84, biển tên 16); pháp tuyến hộp hướng ra ngoài; `push/pop` biến đổi đúng (điểm `(1, 0, 0)` trong khung yaw 90° ra `(0, 0, −1)`); `detail` + `setTier('low')` đổi `drawRange`; `lift` đổi `baseHeight` và đẩy biển tên ra chân đồi; `windows` tất định theo seed và tôn trọng `skip`; `checkLandmark` bắt được: quá ngân sách, vượt `LANDMARK_MAX_TOP`, chân ra ngoài mặt ụ, quá bề ngang, hai mesh.
- `led-dots.spec.ts`: mặt nạ hình chữ nhật đặc → số chấm ≈ diện tích / (bước² · 0.866) ± 10 %; hàng lẻ lệch nửa bước; không có hai chấm gần hơn 0.6 bước; vượt trần thì tự nới bước và trả ≤ 4 096; chấm mang đúng chỉ số ký tự; mặt nạ rỗng → mảng rỗng.
- `led-flicker.spec.ts` (lấy mẫu 120 s, bước 1/120 s, cho cả ba seed): tất định; ≥ 85 % thời gian ở mức ≥ 1; mức nhỏ nhất ≥ 0.14 (kiểu nhẹ ≥ 0.45); trong mọi cửa sổ 1 giây có ≤ 3 lần tụt xuống ≤ 0.2; hai cơn liên tiếp cách nhau ≥ 2 s; có ít nhất một cơn "sụt áp" và một cơn thường trong 120 s; ba ký tự không cùng ở mức < 1 quá 5 % thời gian.

**E2E (`tests/e2e/landmarks.spec.ts`, project `mobile-chromium` bắt buộc xanh):**

1. *Thứ tự và hợp đồng.* `list()` trả đúng 6 id theo thứ tự §1; `problems` rỗng cho cả 5 công trình; sau vòng tích hợp không còn `placeholder`.
2. *Hướng đầu tiên.* Ngay sau tap-to-start: `led-sign` có `behindness > 0.99`; `screenRect('led-sign')` nằm trọn trong viewport theo chiều ngang, tâm lệch tâm màn hình < 25 px, mép dưới của khung tên cao hơn đỉnh ngôi sao; chụp `landmark-ring-start.png`.
3. *Chữ đúng và có dấu.* `sign().text === 'Merry Christmas Nguyệt'`; 20 ký tự khác khoảng trắng, mỗi ký tự ≥ 8 chấm; `fontOk === true`; hộp bao của `ệ` cao hơn **và** thấp hơn hộp bao của `u` (có mũ ở trên, có dấu nặng ở dưới): `bbox(ệ).maxY > bbox(u).maxY + 0.05` và `bbox(ệ).minY < bbox(u).minY − 0.03`; `dotCount ≤ 4096`.
4. *Vuốt thật.* Kéo trái → phải bằng pointer thật nhiều lần; vật thể có `behindness` lớn nhất lần lượt là sign → Thăng Long Capital → FPT → Công đoàn → Riverview → homestay → sign. Kéo phải → trái thì ngược lại.
5. *Từng vật thể.* Với mỗi id: `faceLandmark(id, { duration: 0 })` → `rise === 1`, `screenRect` giao với viewport; chụp ở độ lệch 0°, −18°, +18° (ba ảnh mỗi vật thể, lưu `test-results/landmarks/`).
6. *Ẩn nửa gần và ngân sách.* Quét 72 bước yaw quanh đủ 360°: mỗi bước ≤ 3 ô `visible`; ô đối diện chính diện luôn ẩn; `perf().drawCalls ≤ 47` (và ≤ 34 với `?tier=low`); số tam giác tăng so với lúc `isolate` ẩn vòng ≤ 5 500; không có lỗi console.
7. *Không cản thao tác.* Với một công trình ngay sau cây: chạm thiệp vẫn mở thiệp; nhấn đúp hộp quà vẫn vào luồng xé; chạm vào chỗ chỉ có công trình thì `mode` giữ nguyên; kéo và pinch vẫn xoay và zoom.
8. *Chập chờn.* `setSignTime(t)` với 600 giá trị t (30 s, bước 0.05): mức nhóm 0 luôn = 1; mỗi nhóm 1–3 có ≥ 80 % mẫu ≥ 0.999 và ít nhất một mẫu < 1; không mẫu nào < 0.14.
9. *Reduced motion.* `page.emulateMedia({ reducedMotion: 'reduce' })`: mọi mức = 1 tại mọi t; khi quét yaw, `rise` chỉ nhận 0 hoặc 1.
10. *Viewport khác.* 430×932 và 375×667: biển LED nằm trọn trong chiều ngang, tên không bị cắt. 1280×800 (desktop, chỉ cần chạy được): tên hiện đủ, không lỗi.

**E2E đối chiếu ảnh (`tests/e2e/landmarks-compare.spec.ts`, chạy máy cục bộ; tự `test.skip` khi không có `assets/inbox/<file>`):**

- Với mỗi công trình: mở `?debug=1&landmark=<slug>&daylight=1&view=photo&…` (tham số góc lấy từ notes của builder), chụp, dùng `sharp` ghép cạnh ảnh gốc → `test-results/landmarks/<slug>-compare.png` (không commit).
- Dò màu tự động trên vùng `screenRect` (ngưỡng rộng, tính theo hue/độ sáng): Thăng Long Capital có ≥ 25 % điểm ảnh trắng-xám sáng và có điểm đỏ lẫn xanh lá ở dải dưới; FPT có ≥ 25 % trắng, có cam (chữ) và xanh lá; Công đoàn có ≥ 30 % vàng (hue 38–55°), có tím (hue 255–285°) ở trên và xanh lơ nhạt ở giữa; Riverview có ≥ 25 % kem/nâu nhạt, có nâu sẫm ở phần dưới và đỏ ở đỉnh; homestay có ≥ 30 % cam đất (hue 12–28°), có trắng (giường) và đen.
- Bước bắt buộc bằng mắt: agent mở từng ảnh `-compare.png`, dò checklist của §6–§10, ghi kết quả vào `docs/plans/16-notes/framework.md`. Dòng nào ✘ thì trả về builder tương ứng (hoặc tự sửa trong vòng tích hợp).

**Vòng tích hợp (sau khi gộp đủ 6 nhánh):** `npm run check`; `npm run e2e`; spec đối chiếu; chụp `docs/screenshots/landmark-ring-<id>.png` cho 6 ô; cân `uSelfLight`, `uFogScale`, cường độ LED cho hài hoà với cây (cây vẫn phải là thứ sáng nhất khung hình); đo fps bằng `scripts/perf-measure.mjs` trước và sau, ghi vào notes.


---

## 6. Track B1 – Thăng Long Capital (`thang-long-capital`)

- **Ảnh gốc:** `assets/inbox/thang-long-capital.png` (ảnh Street View chụp từ dưới đường lên). Ảnh phụ trong thư mục tham chiếu (§14): phối cảnh nhìn từ trên và mặt bằng (mỗi tháp hình chữ H).
- **Là gì:** hai tháp chung cư 35 tầng (T3, T4 của Thăng Long Victory, An Khánh, Hoài Đức) trên khối đế kính 5 tầng.
- **Hằng số:** `SLUG = 'thang-long-capital'`, `TRIANGLE_BUDGET = 1900`, `LIFT = 0`, seed `0x71c1`, `plateX = -2.75`. Cao tối đa 6.2.
- **Bố cục:** tháp A to, gần, ở cánh trái; tháp B lùi sau và xoay ở cánh phải; khối đế nối hai tháp; vùng giữa (bị cây che) chỉ có khối đế.

**Bảng màu**

| Tên | Hex | Dùng cho |
|-----|-----|----------|
| `WHITE` | `#f1f3f5` | thân tháp |
| `TRIM` | `#dfe3e6` | trụ đế, mái đế, khối kỹ thuật |
| `SLOT` | `#59636e` | khe ban công giữa mỗi tháp |
| `GLASS` | `#5b6f86` | cửa sổ tháp chưa sáng |
| `PODIUM` | `#2b3644` | kính đế |
| `PODIUM_WIN` | `#3a4a5e` | ô kính đế |
| `SIGN_RED` / `SIGN_GREEN` | `#d5343c` / `#2e9b5a` | biển cửa hàng |
| `SHOP_LIT` | `#ffe0a8` | mặt tiền cửa hàng sáng đèn |
| `LIT` | `#ffd58a`, `#ffe8b8`, `#cfe6ff` | cửa sổ sáng |
| `TREE` / `TRUNK` | `#2f6f3e` / `#6b4a34` | cây |
| `LAMP_POLE` / `LAMP` | `#3f8f5a` / `#fff1d6` | cột đèn chùm cầu |

**Công thức dựng** (toạ độ `x0, x1, y0, y1, z0, z1`)

1. **Khối đế:** `box(-3.4, 3.4, 0, 0.9, -1.0, 0.7, PODIUM, { top: TRIM })`.
2. **Trụ trắng của đế:** 9 trụ tại `x = -3.36 + i · 0.84`: `box(x - 0.04, x + 0.04, 0.26, 0.9, 0.7, 0.75, TRIM, { faces: 'xXZ' })`.
3. **Kính đế:** `windows({ origin: [-3.32, 0.3, 0.7], cols: 16, rows: 3, cellW: 0.415, cellH: 0.2, winW: 0.33, winH: 0.15, dark: PODIUM_WIN, lit: ['#ffd58a', '#cfe6ff'], litRatio: 0.3 })`.
4. **Dải cửa hàng tầng trệt** (y 0.02–0.24): `windows({ origin: [-3.3, 0.02, 0.7], cols: 8, rows: 1, cellW: 0.83, cellH: 0.22, winW: 0.72, winH: 0.2, dark: '#1f2730', lit: [SHOP_LIT], litRatio: 0.75, glow: 0.9 })`. Biển hiệu ngay trên (y 0.2–0.27, z = 0.715, `glow: 0.7`, `shade: false`): một biển đỏ x ∈ [−3.2, −2.5]; một biển hai sọc x ∈ [−1.25, −0.45] (nửa trên đỏ, nửa dưới xanh lá); một biển đỏ nhỏ x ∈ [1.6, 2.2].
5. **Tháp A** (cánh trái, mặt trước z = 0.5, lưng z = −0.8):
   - cánh trái `box(-3.35, -2.63, 0.9, 6.05, -0.8, 0.5, WHITE, { top: LANDMARK_SNOW })`, khối kỹ thuật `box(-3.25, -2.75, 6.05, 6.2, -0.6, 0.3, TRIM, { top: LANDMARK_SNOW })`;
   - cánh phải `box(-2.07, -1.35, 0.9, 5.8, -0.8, 0.5, WHITE, { top: LANDMARK_SNOW })`;
   - khe giữa lõm 0.4: `box(-2.63, -2.07, 0.9, 5.55, -0.8, 0.1, SLOT, { faces: 'YZ', top: TRIM })`;
   - cửa sổ cánh trái: `windows({ origin: [-3.31, 1.0, 0.5], cols: 3, rows: 21, cellW: 0.213, cellH: 0.232, winW: 0.13, winH: 0.13, dark: GLASS, lit: LIT, litRatio: 0.3 })`; cánh phải: như vậy với `origin: [-2.03, 1.0, 0.5]`, `rows: 20`;
   - ban công trong khe: `windows({ origin: [-2.615, 1.0, 0.1], cols: 2, rows: 19, cellW: 0.265, cellH: 0.232, winW: 0.23, winH: 0.09, dark: '#3d4652', lit: ['#ffd58a', '#ffb86b'], litRatio: 0.45 })`.
6. **Tháp B** (cánh phải, lùi sau, xoay): `kit.push(2.35, 0, -0.55, -28)`; thân đi từ mặt ụ, xuyên qua khối đế:
   - `box(-1.0, -0.28, 0, 5.85, -0.65, 0.5, WHITE, { top: LANDMARK_SNOW })`, `box(0.28, 1.0, 0, 5.6, -0.65, 0.5, WHITE, { top: LANDMARK_SNOW })`, khe `box(-0.28, 0.28, 0, 5.35, -0.65, 0.12, SLOT, { faces: 'YZ', top: TRIM })`;
   - cửa sổ mặt trước từ y = 1.0: hai cánh 3 × 20 và 3 × 19 (cùng kích thước ô với tháp A, `origin` x = −0.96 và 0.32), khe 2 × 18 (`origin: [-0.265, 1.0, 0.12]`);
   - cửa sổ mặt hông phải (mặt cục bộ +X; sau khi xoay −28° đây là mặt hông quay về phía người xem): `windows({ origin: [1.0, 1.0, 0.45], right: [0, 0, -1], cols: 4, rows: 19, cellW: 0.27, cellH: 0.232, winW: 0.15, winH: 0.13, dark: GLASS, lit: LIT, litRatio: 0.3 })`;
   - `kit.pop()`. Đã kiểm: sau khi xoay, góc xa nhất của tháp B ở x = 3.54 (≤ 3.6) và z = −1.59 (≥ −1.95).
7. **Chi tiết (`detail`)**:
   - 5 cây tại `(x, z)` = (−3.3, 1.45), (−2.2, 1.6), (−0.9, 1.7), (0.9, 1.7), (2.2, 1.5): thân `prism(x, z, 0, 0.5, 0.045, 0.035, 4, TRUNK, { cap: false })`, tán `blob(x, 0.85, z, 0.42, TREE, { top: LANDMARK_SNOW })`;
   - 2 cột đèn chùm cầu tại (−1.55, 1.5) và (1.55, 1.55): cột `prism(x, z, 0, 0.95, 0.02, 0.02, 3, LAMP_POLE, { cap: false })`, 7 quả cầu `blob(…, 0.055, LAMP, { glow: 1.6, shade: false, sides: 3 })` xếp hình tán cây: (±0.12, 0.55), (±0.09, 0.72), (±0.05, 0.86), (0, 0.98) theo (lệch x, y).

Ước tính ≈ 1 600 tam giác (cửa sổ ≈ 1 000). Nếu vượt ngân sách: bỏ cửa sổ hông tháp B trước, rồi giảm số hàng cửa sổ (tăng `cellH`).

**Checklist đặc điểm nhận diện (= `SIGNATURE`, đúng thứ tự)**

1. `two white towers flanking the centre` – hai tháp trắng ở hai cánh, tháp trái to và gần hơn.
2. `dark balcony slot down the middle of each tower` – mỗi tháp là hai bản trắng kẹp một khe ban công tối chạy suốt chiều cao.
3. `uneven notched crown` – đỉnh tháp lệch nhau: cánh trái cao nhất, khe giữa thấp nhất.
4. `dark glass podium with white piers` – khối đế kính tối có các trụ trắng đứng.
5. `lit shop strip with red and green signs` – dải cửa hàng sáng đèn ở tầng trệt, có biển đỏ và biển đỏ-xanh lá.
6. `right tower set back and rotated` – tháp phải lùi sau và xoay, thấy được cả mặt hông.
7. `street trees and white globe-cluster lamps` – hàng cây và cột đèn chùm cầu trắng phía trước.

**Góc chụp đối chiếu (gợi ý):** `&daylight=1&view=photo&az=-12&el=-8&dist=9&ty=3.4` (camera thấp, ngước lên như ảnh gốc).

**Unit test riêng** (đỉnh core là `coreTriangles × 3` đỉnh đầu của attribute `position`; độ cao tính từ mặt đất): có đỉnh với `x < -1.3` và `y > 6.5` (tháp A) và có đỉnh với `x > 1.3` và `y > 6.0` (tháp B); không có đỉnh core nào với `|x| < 1.0` và `y > 1.6` (giữa chỉ có khối đế); số đỉnh có `aGlow > 0` ≥ 600 (≥ 100 cửa sổ sáng); `coreTriangles / triangles ≥ 0.75`.

---

## 7. Track B2 – ĐH FPT Hòa Lạc (`fpt-university`)

- **Ảnh gốc:** `assets/inbox/fpt-university.png` (chụp từ trên cao, chính diện). Ảnh phụ (§14): cận cảnh mô-đun mặt đứng, mặt cắt dọc cho dáng bậc thang, góc 3/4.
- **Là gì:** toà hành chính của Võ Trọng Nghĩa Architects, 7 tầng, mặt đứng bàn cờ từ các mô-đun bê tông đúc sẵn, mỗi ô rỗng là một ban công có cây, mái bậc thang trồng cây.
- **Hằng số:** `SLUG = 'fpt-university'`, `TRIANGLE_BUDGET = 2200`, `LIFT = 2.0`, seed `0xf97`, `plateX = 2.75`. Cao tối đa 4.2 tính từ mặt đồi.
- **Bố cục:** khối bậc thang đỉnh ở cánh trái, yên ngựa thấp ở giữa, cánh phải 6 tầng có cầu thang lộ thiên; sân gạch đỏ, hàng cọ và dòng chữ cam ở phía trước bên trái.

```ts
export const FPT_MODULE = 0.4; // bề ngang một mô-đun
export const FPT_FLOOR = 0.44; // chiều cao một tầng
/** Số tầng của 18 cột, từ x = -3.6 sang phải. Cột 13 là cầu thang lộ thiên. */
export const FPT_HEIGHTS = [3, 4, 5, 6, 7, 7, 7, 6, 5, 4, 4, 4, 4, 2, 6, 6, 6, 6] as const;
```

**Bảng màu**

| Tên | Hex | Dùng cho |
|-----|-----|----------|
| `PANEL` | `#f4f5f2` | mô-đun đặc, hông, lưng |
| `VOID` | `#1e2a26` | lòng ô rỗng |
| `VOID_GLASS` | `#27353d` | kính trong ô rỗng (chưa sáng) |
| `PLANT` | `#3f8f4f` | cây ban công, cây mái |
| `ENTRANCE` | `#2c4a55` | kính sảnh |
| `RAIL` | `#c9ced2` | lan can mái |
| `STAIR` | `#9aa3a8` | cầu thang |
| `BRICK` | `#b4553f` | sân gạch đỏ |
| `LETTER` / `LETTER_EDGE` | `#f26f21` / `#b84e12` | chữ "FPT UNIVERSITY" |
| `PALM_TRUNK` / `PALM_LEAF` / `PALM_TOP` | `#8a7a63` / `#2f7f48` / `#3c9457` | cọ |

**Công thức dựng** (`x(c) = -3.6 + c · FPT_MODULE`, `H = FPT_HEIGHTS`, ký hiệu `M`, `F`)

1. **Lõi theo từng cụm cột cùng chiều cao** (10 cụm): `box(x0, x1, 0, h · F, -0.7, 0.36, PANEL, { faces: 'xXYz', top: LANDMARK_SNOW })` và mặt trước tối `quad` tại z = 0.36 màu `VOID`.
2. **Mô-đun đặc nhô ra** cho mọi ô `(c, f)` có `f < H[c]`, `(c + f)` lẻ, `c ≠ 13`, không thuộc sảnh: `box(x(c), x(c) + M, f · F, (f + 1) · F, 0.36, 0.5, PANEL, { faces: 'xXYyZ' })`. Giữ mặt đáy: đồi cao nên camera nhìn từ dưới lên. Đây là thứ tạo ra bàn cờ nổi khối thật.
3. **Ô rỗng** (`(c + f)` chẵn): một lời gọi `windows({ origin: [-3.6, 0, 0.36], cols: 18, rows: 7, cellW: M, cellH: F, winW: 0.3, winH: 0.3, dark: VOID_GLASS, lit: ['#ffd9a0'], litRatio: 0.3, skip })` với `skip(c, f)` đúng khi `f >= H[c]`, `(c + f)` lẻ, `c === 13` hoặc ô thuộc sảnh.
4. **Cây trong ô rỗng (`detail`)**: mỗi ô rỗng một `tri` xanh ở góc dưới (đáy 0.16, cao 0.26, z = 0.44).
5. **Sảnh:** cột 7–8, tầng 0–1 (x ∈ [−0.8, 0], y ∈ [0, 0.88]): `quad` kính `ENTRANCE` tại z = 0.37, nửa dưới thêm `quad` `#ffdca8` `glow: 0.6`; hai cột trắng mảnh hai bên.
6. **Mái bậc thang:** mỗi cụm một lan can `box(x0, x1, h · F, h · F + 0.05, 0.3, 0.34, RAIL, { faces: 'ZY' })`. Trong `detail`: cứ hai cột một cây mái: thân `prism` 3 cạnh cao 0.15, tán `blob(x, h · F + 0.27, -0.1, 0.15, PLANT, { sides: 4, top: LANDMARK_SNOW })`.
7. **Cầu thang lộ thiên** (cột 13, x ∈ [1.6, 2.0]): thân 2 tầng đã có ở bước 1. Với `f = 2..5`: một vế thang là hình bình hành trong mặt phẳng z = 0.3, đi từ `(1.62, f · F)` tới `(1.98, (f + 1) · F)`, dày 0.07, màu `STAIR`, đổi chiều mỗi tầng (zig-zag); chiếu nghỉ `box(1.6, 2.0, f · F, f · F + 0.03, -0.2, 0.3, STAIR)`; hai cột mảnh trắng suốt chiều cao ở x = 1.6 và 1.97.
8. **Sân gạch đỏ:** `quad` tại y = 0.03, x ∈ [−3.4, 0.4], z ∈ [0.55, 1.55], màu `BRICK`.
9. **Dòng chữ:** `text('FPT UNIVERSITY', { center: [-2.3, 0.25, 1.05], width: 2.4, height: 0.34, color: LETTER, stroke: LETTER_EDGE, glow: 0.7, resolution: 400 })`. Không `bg`: chữ cam đứng rời trên sân như ảnh. Đặt lệch trái để không nằm sau cây.
10. **Hàng cọ (`detail`)**: 6 cây tại x = −3.25, −2.65, −2.05, −1.45, −0.85, −0.25, z = 0.8: thân `prism(x, 0.8, 0, 0.7, 0.04, 0.03, 4, PALM_TRUNK, { cap: false })`, tán là nón ngược `prism(x, 0.8, 0.66, 0.9, 0.04, 0.3, 5, PALM_LEAF, { top: PALM_TOP })`.

Ước tính ≈ 1 250 tam giác (mô-đun đặc ≈ 440). Còn dư ngân sách: có thể thêm gờ bóng đổ dưới mỗi mô-đun hoặc cây ban công dạng `blob` 3 cạnh.

**Checklist đặc điểm nhận diện (= `SIGNATURE`)**

1. `white checkerboard of solid modules and dark voids, offset every floor` – bàn cờ ô trắng đặc và ô rỗng tối, lệch nhau từng tầng.
2. `a small tree in the voids` – cây xanh trong các ô rỗng.
3. `stepped silhouette peaking at seven floors on the left` – dáng bậc thang, đỉnh 7 tầng ở cánh trái.
4. `trees and railings on the roof terraces` – cây và lan can trên các bậc mái.
5. `glass entrance void at ground level` – sảnh kính hai tầng ở chân khối chính.
6. `right wing with an exposed zig-zag staircase` – cánh phải có cầu thang zig-zag lộ thiên ở mép trái của nó.
7. `orange FPT UNIVERSITY letters on a red-brick plaza` – chữ cam đứng trên sân gạch đỏ.
8. `row of palm trees in front` – hàng cọ trước toà nhà.

**Góc chụp đối chiếu (gợi ý):** `&daylight=1&view=photo&az=-3&el=10&dist=13&ty=4.0`.

**Unit test riêng:** `FPT_HEIGHTS.length === 18` và `Math.max(...FPT_HEIGHTS) === 7`; `baseHeight === 2.55`; export hàm thuần `fptCells()` trả `{ solid, void }` (danh sách ô `[c, f]`) và test: hai danh sách không giao nhau, ô đặc có `(c + f)` lẻ, ô rỗng có `(c + f)` chẵn, không ô nào thuộc cột 13 hay sảnh, tổng số ô = tổng `FPT_HEIGHTS` trừ cột 13 và 4 ô sảnh; với mỗi cột (trừ 13), đỉnh core cao nhất trong dải x của cột nằm trong `[H · F, H · F + 0.1]` tính từ mặt đồi; số đỉnh có `aGlow > 0` ≥ 60.


---

## 8. Track B3 – Trường ĐH Công đoàn (`dai-hoc-cong-doan`)

- **Ảnh gốc:** `assets/inbox/dai-hoc-cong-doan.png` (chụp từ sân trường, 169 Tây Sơn, Hà Nội). Không tìm được ảnh mặt hông hay mặt sau trên mạng; các mặt đó để tường vàng trơn.
- **Hằng số:** `SLUG = 'dai-hoc-cong-doan'`, `TRIANGLE_BUDGET = 1400`, `LIFT = 1.5`, seed `0xcd69`, `plateX = -2.75`. Cao tối đa 4.7 tính từ mặt đồi.
- **Bố cục:** cánh trái cao 6 tầng nhô ra trước; tháp thang hẹp; khối giữa 4 tầng có hiên lõm xanh nhạt với 4 cột hồng và dòng chữ tím trên mái; cánh phải thấp; cờ đỏ và hai cây tán tròn phía trước.

**Bảng màu**

| Tên | Hex | Dùng cho |
|-----|-----|----------|
| `YELLOW` | `#f2c84b` | tường |
| `YELLOW_LIGHT` | `#f6d56a` | tháp thang |
| `CORNICE` | `#f8dc7c` | gờ mái |
| `BLUE_GLASS` | `#3d6aa6` | cửa kính cánh trái |
| `NAVY` | `#2f4a6e` | 6 cửa sổ vuông tầng trên |
| `PORTICO` | `#93d6ea` | tường trong hiên |
| `DOOR` | `#3a2c28` | cửa, cửa sổ trong hiên |
| `PILLAR` | `#e9a595` | 4 cột hồng |
| `BANNER` / `BANNER_TEXT` | `#1f4fae` / `#ffe36b` | băng rôn |
| `POSTER` | `#2d7fd3` | pa-nô cánh trái |
| `STEP` | `#9b4b3c` | bậc thềm |
| `ROOF_SIGN` | `#6f47b8` | chữ tím trên mái |
| `LATTICE` / `AWNING` | `#eef0ea` / `#2f8f6b` | hoa gió, mái hiên cánh phải |
| `FLAG` / `STAR` | `#da251d` / `#ffdd00` | cờ |
| `TREE` / `TRUNK` | `#3d8b4a` / `#6b4a34` | cây |

**Công thức dựng**

1. **Cánh trái:** `box(-3.5, -1.8, 0, 4.6, -1.0, 0.75, YELLOW, { top: LANDMARK_SNOW })`. Cửa kính mặt trước: `windows({ origin: [-3.4, 0.5, 0.75], cols: 3, rows: 6, cellW: 0.5, cellH: 0.66, winW: 0.36, winH: 0.4, dark: BLUE_GLASS, lit: ['#ffe9b0'], litRatio: 0.3 })`. Phần mặt hông lộ ra phía trên tháp thang (mặt hướng +X, y > 3.4): `windows({ origin: [-1.8, 3.55, 0.7], right: [0, 0, -1], cols: 2, rows: 1, cellW: 0.7, cellH: 0.9, winW: 0.45, winH: 0.5, dark: '#2c3f5c', lit: ['#ffe9b0'], litRatio: 0.25 })`.
2. **Pa-nô xanh** ở góc dưới trái cánh trái: `quad` x ∈ [−3.42, −2.78], y ∈ [0.55, 1.75], z = 0.765, màu `POSTER`, `glow: 0.25`; trên đó 5 vạch trắng ngang mảnh (giả dòng chữ, không viết chữ thật). Bỏ ô cửa sổ bị pa-nô che bằng `skip`.
3. **Tháp thang:** `box(-1.8, -1.2, 0, 3.4, -1.0, 0.45, YELLOW_LIGHT, { top: LANDMARK_SNOW })` với một cột 5 cửa sổ nhỏ `#5a4a3a` (0.16 × 0.2).
4. **Khối giữa** (ghép từ 4 hộp để có hiên lõm thật): trái `box(-1.2, 0, 0, 2.6, -1.0, 0.6, YELLOW)`, phải `box(2.4, 2.6, 0, 2.6, -1.0, 0.6, YELLOW)`, trên `box(0, 2.4, 1.62, 2.6, -1.0, 0.6, YELLOW)`, lõi hiên `box(0, 2.4, 0, 1.62, -1.0, 0.25, PORTICO)`. Gờ mái `box(-1.25, 2.65, 2.6, 2.68, -1.0, 0.66, CORNICE, { top: LANDMARK_SNOW })`.
5. **Sáu cửa sổ vuông tầng trên** (đếm lại theo ảnh khi implement; ban đầu ghi 5): `windows({ origin: [-1.1, 1.9, 0.6], cols: 6, rows: 1, cellW: 0.72, cellH: 0.5, winW: 0.34, winH: 0.34, dark: NAVY, lit: ['#ffe9b0'], litRatio: 0.4 })`.
6. **Trong hiên** (3 gian × 3 tầng): `windows({ origin: [0.1, 0.1, 0.25], cols: 3, rows: 3, cellW: 0.73, cellH: 0.5, winW: 0.3, winH: 0.36, dark: DOOR, lit: ['#ffe2a8'], litRatio: 0.45 })`.
7. **Bốn cột hồng** tại x = 0.07, 0.80, 1.60, 2.33: `box(x - 0.07, x + 0.07, 0.08, 1.62, 0.42, 0.6, PILLAR)`; mỗi cột một dải băng dọc xanh `BANNER` ở y ∈ [0.15, 0.55] trên mặt trước.
8. **Băng rôn ngang:** `text('CHÀO MỪNG', { center: [1.2, 0.7, 0.62], width: 2.3, height: 0.16, color: BANNER_TEXT, bg: BANNER, glow: 0.3 })`.
9. **Bậc thềm:** `box(-0.2, 2.6, 0, 0.08, 0.6, 0.95, STEP)`.
10. **Chữ tím trên mái:** `text('TRƯỜNG ĐẠI HỌC CÔNG ĐOÀN', { center: [0.5, 2.92, 0.55], width: 3.4, height: 0.3, color: ROOF_SIGN, glow: 0.6, resolution: 290 })` (không `bg`: chữ rời trên khung), thêm hai chân đỡ mảnh `#4a4a55`. Chữ phải giữ đủ dấu.
11. **Cánh phải thấp:** `box(2.6, 3.5, 0, 1.5, -1.0, 0.5, YELLOW, { top: LANDMARK_SNOW })`; tấm hoa gió trắng `quad` y ∈ [1.0, 1.4]; mái hiên xanh lá là `quad` dốc ra trước ở y ≈ 0.55–0.7.
12. **Cờ:** cột `prism(3.1, 1.2, 0, 1.7, 0.02, 0.02, 3, '#c9ced2', { cap: false })`; lá cờ đỏ 0.45 × 0.3 vẽ **hai mặt**, ngôi sao vàng là một hình thoi nhỏ, `glow: 0.3`.
13. **Chi tiết (`detail`)**: hai cây tán tròn tại (−0.55, 1.15) và (2.75, 1.2): thân `prism` cao 0.5, tán `blob(x, 0.95, z, 0.45, TREE, { sides: 6, top: LANDMARK_SNOW })`; hai cờ đuôi nheo đỏ nhỏ ở mép phải.

Ước tính ≈ 500 tam giác; ngân sách còn rộng để thêm khung cửa, lan can ban công trong hiên, đèn sân.

**Checklist đặc điểm nhận diện (= `SIGNATURE`)**

1. `yellow walls` – tường vàng.
2. `purple roof letters TRƯỜNG ĐẠI HỌC CÔNG ĐOÀN with diacritics` – chữ tím trên mái, đủ dấu.
3. `light-blue recessed entrance, three bays by three floors` – hiên lõm tường xanh nhạt, 3 gian × 3 tầng.
4. `four salmon pillars` – bốn cột hồng.
5. `blue banner across the entrance` – băng rôn xanh chữ vàng ngang hiên.
6. `six dark-blue square windows on the top floor` – sáu cửa sổ vuông xanh đậm ở tầng trên cùng của khối giữa (ảnh có 6, không phải 5).
7. `taller left wing with blue glass and a blue poster` – cánh trái cao hơn, cửa kính xanh, pa-nô xanh ở góc dưới.
8. `red flag on the right` – cờ đỏ bên phải.
9. `two round trees in front` – hai cây tán tròn trước hiên.

**Góc chụp đối chiếu (gợi ý):** `&daylight=1&view=photo&az=12&el=2&dist=10&ty=4.0`.

**Unit test riêng:** `baseHeight === 2.05`; cánh trái cao hơn khối giữa (đỉnh core cao nhất với `x < -1.8` lớn hơn đỉnh core cao nhất của thân khối giữa ít nhất 1.5 m, không tính chữ mái); có đúng 4 cột (export hằng `PILLAR_XS` dài 4, tăng dần, nằm trong [0, 2.4]); export `ROOF_TEXT === 'TRƯỜNG ĐẠI HỌC CÔNG ĐOÀN'` và `ROOF_TEXT.normalize('NFC') === ROOF_TEXT`.

---

## 9. Track C1 – Tây Hồ River View (`tay-ho-riverview`)

- **Ảnh gốc:** `assets/inbox/tay-ho-riverview.png` (chụp từ dưới đường, phía đầu cong). Ảnh phụ (§14): phối cảnh ngày và đêm của dự án.
- **Là gì:** chung cư "Tây Hồ River View" ở phố Thượng Thụy, phường Phú Thượng, quận Tây Hồ (mặt đường Võ Chí Công, cạnh Ciputra), khoảng 21–25 tầng. Là nhà ở, không phải khách sạn. Ảnh gốc khớp với phối cảnh dự án: đầu hồi bo tròn, khối đế nâu, toà thứ hai phía sau.
- **Hằng số:** `SLUG = 'tay-ho-riverview'`, `TRIANGLE_BUDGET = 1900`, `LIFT = 0`, seed `0x7a40`, `plateX = 2.75`. Cao tối đa 6.2.
- **Bố cục:** tháp chính ở cánh trái, đầu trái bo tròn nửa trụ, thân phẳng kéo sang phải; khối đế nâu nối sang cánh phải; toà thứ hai lùi sau ở cánh phải.

**Bảng màu**

| Tên | Hex | Dùng cho |
|-----|-----|----------|
| `CREAM` | `#efe2c6` | thân tháp |
| `TAN` | `#c8a67a` | băng ngang trên đầu cong |
| `BROWN` | `#7b5238` | 5 tầng dưới, khối đế |
| `PANEL` | `#b3b1ab` | ô panel xám trên nền nâu |
| `FIN` | `#5a3a28` | nẹp đứng nâu sẫm |
| `WINDOW` | `#4a3a30` | cửa sổ chưa sáng |
| `REAR` | `#eadcc0` | toà sau |
| `REAR_STRIPE` | `#b98f62` | sọc đứng toà sau |
| `ROOF` | `#d9ccb0` | tum mái |
| `SIGN` | `#e02b35` | chữ RIVERVIEW |
| `LIT` | `#ffd9a0`, `#ffe8b8` | cửa sổ sáng |

**Công thức dựng** (đầu cong: tâm `(cx, cz) = (-2.45, 0.1)`, bán kính `R = 0.95`, cung `from: 180, to: 360`, tức nửa trụ quay về −X; 8 cạnh)

1. **Đầu cong, phần đế nâu:** `prism(cx, cz, 0, 1.35, R, R, 8, BROWN, { from: 180, to: 360, cap: false })`.
2. **Đầu cong, thân kem:** `prism(cx, cz, 1.35, 5.8, R, R, 8, CREAM, { from: 180, to: 360, top: LANDMARK_SNOW })`.
3. **Băng ngang:** 18 tầng, mỗi tầng cao 0.247. Với tầng `i`: `prism(cx, cz, y, y + 0.11, R + 0.012, R + 0.012, 8, TAN, { from: 180, to: 360, cap: false })` với `y = 1.35 + i · 0.247`.
4. **Cửa sổ trên đầu cong:** với mỗi cạnh `j` của cung (góc `φ_j → φ_{j+1}`, điểm trên cung là `(cx + R·sin φ, cz + R·cos φ)`), gọi `windows({ origin: [điểm tại φ_j, y = 1.40], right: vector đơn vị từ điểm φ_j tới điểm φ_{j+1}, cols: 1, rows: 18, cellW: độ dài cạnh (≈ 0.371), cellH: 0.247, winW: 0.2, winH: 0.1, dark: WINDOW, lit: LIT, litRatio: 0.35 })`. Đi theo chiều góc tăng thì pháp tuyến tự hướng ra ngoài. Với `origin.y = 1.40`, mỗi cửa sổ nằm gọn giữa hai băng ngang.
5. **Thân phẳng:** `box(-2.45, -0.5, 1.35, 5.8, -0.85, 1.05, CREAM, { top: LANDMARK_SNOW })` và phần đế `box(-2.45, -0.5, 0, 1.35, -0.85, 1.05, BROWN)`. Cửa sổ mặt trước: `windows({ origin: [-2.4, 1.40, 1.05], cols: 6, rows: 18, cellW: 0.31, cellH: 0.247, winW: 0.19, winH: 0.1, dark: WINDOW, lit: LIT, litRatio: 0.35 })` (hàng trên cùng kết thúc ở y = 5.77, dưới mái 5.8).
6. **Nẹp đứng nâu sẫm** tại x = −1.78, −1.16, −0.54 (đúng ranh giữa các cột cửa sổ): `box(x - 0.025, x + 0.025, 1.35, 5.8, 1.05, 1.09, FIN, { faces: 'xXZ' })`.
7. **Panel xám trên nền nâu:** thân phẳng `windows({ origin: [-2.4, 0.15, 1.05], cols: 6, rows: 4, cellW: 0.31, cellH: 0.29, winW: 0.24, winH: 0.17, dark: PANEL, lit: ['#ffe0a8'], litRatio: 0.15 })`; đầu cong: mỗi cạnh một cột 4 ô theo cách của bước 4.
8. **Mái:** tum `box(-2.2, -0.9, 5.8, 6.0, -0.5, 0.6, ROOF, { top: LANDMARK_SNOW })`. Biển chữ trên mái đầu cong: `kit.push(-2.6, 5.8, 0.55, 12)`; `text('RIVERVIEW', { center: [0, 0.2, 0], width: 1.5, height: 0.34, color: SIGN, glow: 0.9 })`; hai chân đỡ mảnh; `kit.pop()`. Đỉnh biển ở 6.17 (≤ 6.2).
9. **Khối đế nối:** `box(-0.5, 3.3, 0, 1.0, -1.5, 0.7, BROWN, { top: LANDMARK_SNOW })` với lưới panel xám 8 × 3 trên mặt trước.
10. **Toà sau:** `box(1.0, 3.2, 1.0, 5.5, -1.5, -0.3, REAR, { top: LANDMARK_SNOW })`; cửa sổ `windows({ origin: [1.07, 1.15, -0.3], cols: 6, rows: 16, cellW: 0.345, cellH: 0.265, winW: 0.2, winH: 0.13, dark: WINDOW, lit: LIT, litRatio: 0.3 })`; 3 sọc đứng `REAR_STRIPE` tại x = 1.6, 2.1, 2.6; tum `box(1.3, 2.9, 5.5, 5.75, -1.3, -0.5, ROOF, { top: LANDMARK_SNOW })`.
11. **Chi tiết (`detail`)**: 2 cây ở (0.6, 1.3) và (2.4, 1.3); 1 cột đèn đường có bóng `glow: 1.6` ở (1.5, 1.4).

Ước tính ≈ 1 500 tam giác (đầu cong ≈ 680). Nếu vượt: giảm đầu cong xuống 6 cạnh hoặc 16 tầng. Bỏ qua cần trục, vận thăng, biển báo giao thông trong ảnh (đồ tạm lúc xây).

**Checklist đặc điểm nhận diện (= `SIGNATURE`)**

1. `rounded half-cylinder end on the left` – đầu trái bo tròn.
2. `cream and tan horizontal bands wrapping the curve` – băng ngang kem/nâu nhạt ôm quanh đầu cong.
3. `brown lower floors with grey panels` – các tầng dưới màu nâu có ô panel xám.
4. `dark-brown vertical fins on the flat facade` – nẹp đứng nâu sẫm trên mặt phẳng.
5. `second slab tower behind on the right` – toà thứ hai lùi sau bên phải.
6. `red RIVERVIEW sign on the roof of the curved end` – biển chữ đỏ RIVERVIEW trên mái đầu cong.
7. `flat roofs with parapet blocks` – mái bằng có tum.

**Góc chụp đối chiếu (gợi ý):** `&daylight=1&view=photo&az=-28&el=-8&dist=10&ty=3.6`.

**Unit test riêng:** có đỉnh core với `x < -3.3` (đầu cong vươn tới x ≈ −3.4) và mọi đỉnh core có `y > 1` (tính từ mặt đất) và `x < -2.45` nằm trong đường tròn tâm `(cx, cz)` bán kính `R + 0.05`; đỉnh cao nhất nằm ở `x < 0` (tháp chính) và ≥ 6.5 tính từ mặt đất; toà sau: có đỉnh với `x > 1`, `z < -0.3`, `y > 5.5`; số đỉnh có `aGlow > 0` ≥ 400.

---

## 10. Track C2 – Căn phòng homestay (`homestay`)

- **Ảnh gốc:** `assets/inbox/homestay-lac-long-quan.png`. Bỏ qua dòng chữ quảng cáo "Cityhouse Tây Hồ" và logo trên ảnh. Chủ dự án có thể gửi thêm ảnh; nếu có, ảnh mới thắng công thức dưới đây.
- **Ý tưởng:** sa bàn kiểu "nhà búp bê cắt góc": chỉ có sàn, tường sau và tường trái, không trần, không tường trước. Góc phòng quay ra xa người xem, hai bức tường mở về phía cây giống đúng góc máy của ảnh. Giữ nguyên nội thất trong ảnh, không thêm đồ trang trí Giáng sinh (câu hỏi mở 5).
- **Hằng số:** `SLUG = 'homestay'`, `TRIANGLE_BUDGET = 1200`, `LIFT = 2.4`, seed `0x4057`, `plateX = -2.75`. Cao tối đa 3.8 tính từ mặt đồi.
- **Khung phòng:** `kit.push(0.2, 0, -1.7, -35)`. Trong khung này: gốc là **góc phòng**, `u = x` chạy dọc tường sau (sang phải, về phía người xem), `w = z` chạy dọc tường trái (về phía người xem), tường cao `H = 2.7`. Tường sau dài 3.6 (`u ∈ [0, 3.6]`), tường trái dài 2.6 (`w ∈ [0, 2.6]`). Sàn là hình chữ nhật 3.6 × 2.6 **cắt vát góc trước-phải** theo đoạn nối `(u, w) = (3.6, 1.5)` và `(2.04, 2.6)` để vừa mặt đồi. Đã kiểm: mọi góc sàn, hốc tắm và bề dày tường nằm trong mặt ụ.

**Bảng màu**

| Tên | Hex | Dùng cho |
|-----|-----|----------|
| `WALL` | `#b5532e` | tường cam đất |
| `WALL_WASH` | `#d9713f` | dải tường hắt sáng dưới khe trần |
| `WALL_BACK` | `#8f3f22` | mặt ngoài tường |
| `FLOOR` | `#38383b` | sàn thảm xám than |
| `COVE` | `#2a211d` | khung trần tối |
| `LED` | `#ffcf8a` | dải LED hắt trần |
| `BLACK` | `#141414` | khung vòm, đầu giường, kệ |
| `PLATFORM` | `#1c1c1e` | bệ giường |
| `DUVET` / `PILLOW` | `#f3f0ea` / `#faf8f3` | chăn, gối trắng |
| `THROW` | `#c5622c` | khăn len cam vắt cuối giường |
| `CUSHION_A` / `CUSHION_B` | `#d9772f` / `#efe6d6` | gối tựa hoạ tiết |
| `ART_BG` / `ART_INK` / `ART_CLAY` | `#e9e2d5` / `#1a1a1a` / `#c8643a` | tranh trừu tượng |
| `SCONCE` / `SCONCE_GLOW` | `#4a3024` / `#ffb066` | đèn tường tròn |
| `NOOK_FLOOR` / `TUB` | `#cfc6b8` / `#f2efe9` | sàn hốc tắm, bồn tắm |
| `GLASS_BLOCK` / `GLASS_FRAME` | `#cfe8f0` / `#9fb8c2` | tường gạch kính |
| `AC` | `#f2f2f2` | máy lạnh |
| `VASE` / `PAMPAS` | `#dfe9f0` / `#d9c7a0` | bình, cỏ lau |

**Công thức dựng** (toạ độ `(u, y, w)` trong khung phòng)

1. **Sàn:** ngũ giác `(0, 0)`, `(3.6, 0)`, `(3.6, 1.5)`, `(2.04, 2.6)`, `(0, 2.6)` tại y = 0.02, màu `FLOOR` (3 tam giác, pháp tuyến hướng lên).
2. **Tường sau:** `box(0, 3.6, 0, 2.7, -0.1, 0, WALL, { top: LANDMARK_SNOW })`, rồi phủ mặt lưng (`w = -0.1`) bằng `WALL_BACK`.
3. **Tường trái có cửa vòm:** cửa mở tại `w ∈ [0.75, 1.95]`, chân thẳng cao 1.45, trên là nửa đường tròn bán kính 0.6 (đỉnh vòm 2.05). Mặt trong của tường (tại `u = 0`, pháp tuyến +u) ghép từ: mảng `w ∈ [0, 0.75]`, mảng `w ∈ [1.95, 2.6]`, và 6 tứ giác nối cung vòm lên mép trên tường. Thêm má tường dày 0.1 ở mép trước và trong lòng vòm. Viền vòm `BLACK` rộng 0.06 quanh cửa (nổi 0.01).
4. **Hốc tắm sau cửa vòm** (`u ∈ [-1.1, 0]`, `w ∈ [0.7, 2.3]`): sàn `NOOK_FLOOR`; tường cuối hốc (mặt phẳng `u = -1.1`, quay về +u) là gạch kính: `windows({ origin: [-1.09, 0.95, 2.2], right: [0, 0, -1], cols: 5, rows: 5, cellW: 0.28, cellH: 0.28, winW: 0.25, winH: 0.25, dark: null, lit: [GLASS_BLOCK], litRatio: 1, glow: 0.8 })` trên nền `quad` `GLASS_FRAME`; tường bên hốc (mặt phẳng `w = 0.7`) màu `WALL`; bồn tắm `box(-1.0, -0.15, 0.02, 0.5, 1.0, 2.2, TUB)`.
5. **Khe trần hắt sáng:** khung tối chạy dọc đỉnh hai tường: `box(0, 3.6, 2.45, 2.7, 0, 0.3, COVE)` và `box(0, 0.3, 2.45, 2.7, 0.3, 2.6, COVE)`; ngay dưới là dải LED `quad` cao 0.08 (y ∈ [2.36, 2.44]) trên cả hai tường, màu `LED`, `glow: 1.4`, `shade: false`; dưới nữa là dải `WALL_WASH` y ∈ [2.0, 2.36].
6. **Giường** (đầu giường sát tường sau): bệ `box(1.05, 2.95, 0.02, 0.3, 0.1, 2.0, PLATFORM)`; chăn `box(1.1, 2.9, 0.3, 0.62, 0.12, 1.95, DUVET)`; khăn len cam vắt ngang phần cuối giường `box(1.08, 2.92, 0.3, 0.64, 1.25, 1.75, THROW)`.
7. **Gối:** hai gối trắng `box(1.2, 1.95, 0.62, 0.85, 0.15, 0.5, PILLOW)` và `box(2.05, 2.8, 0.62, 0.85, 0.15, 0.5, PILLOW)`; hai gối tựa dựng phía trước `box(1.6, 2.0, 0.62, 0.9, 0.5, 0.62, CUSHION_B)` và `box(2.0, 2.4, 0.62, 0.9, 0.5, 0.62, CUSHION_B)`, mỗi gối thêm 2–3 mảng hoạ tiết `CUSHION_A` và `BLACK` trên mặt trước.
8. **Đầu giường và kệ đen:** tấm `box(0.7, 3.6, 0.3, 1.05, 0, 0.06, BLACK)`, kệ `box(0.7, 3.6, 1.0, 1.06, 0, 0.22, BLACK)`.
9. **Tranh trừu tượng** trên tường sau, `u ∈ [1.75, 2.25]`, `y ∈ [1.45, 2.25]`, nổi 0.02: nền `ART_BG`, viền `BLACK` mảnh, 5–6 mảng `ART_INK` và `ART_CLAY` (hình chữ nhật và nửa hình tròn ghép từ `tri`) xếp như ảnh.
10. **Hai đèn tường tròn** trên tường sau (viết hàm phụ `disc(u, y, r, color, face)` ghép 8 `tri` trong mặt phẳng tường): trái tại `(1.25, 1.75)`: quầng `SCONCE_GLOW` r 0.16 `glow: 1.6`, đĩa `SCONCE` r 0.09 nổi phía trước; phải tại `(3.2, 1.85)`: quầng r 0.21, đĩa r 0.14.
11. **Chi tiết (`detail`)**: máy lạnh `box(0, 0.2, 2.1, 2.36, 1.0, 1.7, AC)` trên cửa vòm; đèn bàn trắng nhỏ (`blob` r 0.07, `glow: 1.2`) và khung ảnh nhỏ trên kệ tại u ≈ 0.95; tượng chim nhỏ trên kệ tại u ≈ 2.6; bình trắng-xanh (hai `blob` chồng, r 0.14 và 0.1) tại `(u, w) = (3.3, 1.2)` với 4–5 cọng cỏ lau `PAMPAS` là các `tri` cao tới y ≈ 1.9, vẽ hai mặt.

Ước tính ≈ 650 tam giác. Còn dư ngân sách: bo tròn gối, thêm nếp khăn len, lan can hốc tắm.

**Checklist đặc điểm nhận diện (= `SIGNATURE`)**

1. `burnt-orange walls` – tường cam đất.
2. `dark ceiling cove with a warm LED strip` – khe trần tối có dải LED vàng ấm.
3. `white bed with an orange knit throw` – giường trắng, khăn len cam vắt cuối giường.
4. `white pillows and patterned cushions` – gối trắng và gối tựa hoạ tiết cam-đen-kem.
5. `black headboard with a ledge` – đầu giường đen liền kệ.
6. `two round wall sconces` – hai đèn tường tròn, phát quầng sáng ấm.
7. `abstract art above the bed` – tranh trừu tượng đen-kem-cam phía trên giường.
8. `black arched doorway on the left wall` – cửa vòm viền đen ở tường trái.
9. `glowing glass-block window and white bathtub behind the arch` – sau cửa vòm là tường gạch kính sáng và bồn tắm trắng.
10. `pampas grass in a white vase` – bình trắng cắm cỏ lau ở phía trước bên phải.
11. `charcoal floor` – sàn xám than.

**Góc chụp đối chiếu (gợi ý):** `&daylight=1&view=photo&az=0&el=6&dist=8&ty=4.3` (góc phòng đã xoay sẵn nên nhìn thẳng là ra đúng góc máy của ảnh).

**Unit test riêng:** `baseHeight === 2.95`; đỉnh cao nhất ≤ 2.95 + 2.75; export hằng `ROOM = { yaw: -35, back: 3.6, left: 2.6, height: 2.7 }` và test rằng 5 đỉnh sàn sau khi biến đổi đều thoả `insideLandmarkPad`; có đỉnh `aGlow ≥ 1.4` (dải LED) và đỉnh `aGlow ≥ 1.6` (đèn tường); `coreTriangles / triangles ≥ 0.7`.


---

## 11. Tương tác và các chế độ khác

- Vòng nền **không pickable**: mọi object ở layer 0, `Picker` chỉ raycast `LAYER_PICKABLE`. Không thêm listener, không đổi cursor.
- Không đổi hành vi drag, pinch, tap, double-tap, swipe. Chạm vào công trình giống hệt chạm vào nền trống.
- Khi xem thiệp hoặc xé quà, vòng nền giữ nguyên trạng thái (vẫn cập nhật ẩn/hiện theo yaw); không cần tạm dừng vì chi phí mỗi frame gần như bằng 0.
- Auto-rotate (0.08 rad/s) đưa mỗi ô đi qua sau cây trong khoảng 13 giây: đủ chậm để nhận ra từng công trình.

## 12. Hiệu năng (tóm tắt; số liệu ở §5.4)

- Mục tiêu giữ nguyên: 60 fps trên iPhone 14 Pro Max Safari. Vòng nền thêm tối đa 3 draw call và ≤ 5 500 tam giác cùng lúc, 2 shader program, 5 texture nhỏ, 0 cấp phát mỗi frame.
- Mọi công trình tĩnh: không animation theo đỉnh, không `update()` (trừ khi builder thật sự cần; nếu có thì không cấp phát).
- Tier `low`: bỏ hình học `detail`, không bloom nên tăng `uGlow` và `uSelfLight`, biển LED tự vẽ quầng.
- Đo trước và sau bằng `scripts/perf-measure.mjs`; nếu fps trung bình giảm quá 2 fps trên `mobile-chromium` thì giảm theo thứ tự: bỏ anisotropy của texture chữ, giảm số chấm LED (tăng `LED_DOT_PITCH`), đưa thêm cửa sổ vào `detail`.

## 13. Acceptance criteria

Chung (track A chịu trách nhiệm sau vòng tích hợp):

- [ ] Mở trang: biển LED "Merry Christmas Nguyệt" nằm ngay sau cây, đọc được, đủ dấu ở chữ "ệ", không chạm nút nhạc, không bị ngôi sao che tên.
- [ ] Vuốt trái → phải gặp đúng thứ tự: biển LED → Thăng Long Capital → ĐH FPT → ĐH Công đoàn → Tây Hồ River View → homestay → biển LED.
- [ ] Vật thể đứng yên so với cây (xoay cùng `root`), không bao giờ xuất hiện giữa camera và cây.
- [ ] 2–3 chữ cái của biển LED chập chờn không đều, phần lớn thời gian sáng ổn định; không nháy cả biển; `prefers-reduced-motion` thì đứng yên.
- [ ] Mỗi công trình: `checkLandmark` rỗng, đúng 1 draw call, trong ngân sách tam giác, checklist đặc điểm nhận diện được tick đủ trong notes kèm ảnh đối chiếu cạnh ảnh gốc.
- [ ] Ở cỡ điện thoại (430×739, không zoom) nhận ra được từng công trình mà không cần đọc biển tên.
- [ ] Draw call ≤ 47 (high) và ≤ 34 (low); không lỗi console; fps không giảm quá 2 so với trước.
- [ ] Chạm thiệp, nhấn đúp quà, kéo, pinch hoạt động như cũ khi có công trình phía sau.
- [ ] `npm run check` và `npm run e2e` (project `mobile-chromium`) xanh; `landmarks-compare.spec.ts` chạy xanh trên máy có `assets/inbox`.
- [ ] Không có ảnh của bên thứ ba trong `public/`, `docs/` hay bundle; `dist/` không tăng quá 40 kB gzip.
- [ ] `window.__xmas.landmarks` có đủ API ở §5.8 và được ghi vào `docs/plans/11-testing.md`.

Riêng từng builder: xem "Định nghĩa xong" ở §4.7 và mục unit test riêng của mình.

## 14. Ảnh tham chiếu

- **Chính (của chủ dự án):** `assets/inbox/*.png`, 5 file như bảng §1. Chỉ để nhìn và so; không copy vào `public/`, không dùng làm texture.
- **Phụ (từ web, chỉ để xem, không đưa vào repo):** `C:\Users\anhla\AppData\Local\Temp\claude\s\402287162342\scratchpad\landmark-refs\`, mỗi địa điểm một thư mục con, kèm `README.txt` ghi nguồn. Thư mục tạm này có thể bị dọn; nguồn để tải lại:
  - FPT: bài của Dezeen (2017-10-20, "Vo Trong Nghia … chequerboard facade FPT University") và Designboom (2017-10-23): mặt đứng, cận cảnh mô-đun, mặt cắt dọc.
  - Thăng Long Capital: trang dự án trên cafeland.vn (phối cảnh từ trên, mặt bằng hình chữ H).
  - Tây Hồ River View: trang dự án trên muaban.net (phối cảnh ngày và đêm).
  - ĐH Công đoàn: tuyensinhso.vn (chỉ có ảnh ký túc xá, dùng tham khảo màu vàng).
  - Homestay: không có ảnh phụ.

## 15. Rủi ro

| Rủi ro | Xử lý |
|--------|-------|
| Cây che phần giữa nên ở chính diện không thấy trọn công trình | Bố cục hai cánh + `LIFT`; ảnh nghiệm thu chụp cả ở độ lệch ±18°. Nếu vẫn khó nhận ra: tăng `LIFT` (kit cho tới 3) |
| Chữ script "Nguyệt" thành chấm LED khó đọc | Chỉnh `LED_DOT_PITCH`, `LED_DOT_SIZE`, `LED_COVERAGE` trong `led-config.ts`; phương án lui: đổi font tên sang "Patrick Hand" (đã tự host, có tiếng Việt) |
| Dancing Script về muộn hoặc không tải được | Chuỗi font dự phòng + dựng lại một lần khi `document.fonts.ready`; test `fontOk` |
| Biển LED bị cắt ở mép trên khi màn hình rất thấp hoặc trên desktop | Chấp nhận trên desktop (chỉ cần chạy được); trên điện thoại đã chiếu thử 739 và 932 px |
| Đồi tuyết cao trông như bệ đá | Track A cân màu `LANDMARK_SNOW_SHADE` và độ thoải sau khi gộp (đổi hệ số trong `mound()`, không đổi API) |
| Sáu nhánh cùng thêm `kit.ts` | Bước 0 đưa `kit.ts` vào commit nền; nếu không thì các bản giống nhau từng byte |
| Màu ban đêm lệch xa ảnh ban ngày | So màu ở chế độ `daylight`; cảnh đêm chỉ cần giữ đúng tông |
| Bloom làm cửa sổ sáng nhoè thành mảng | Giảm `uGlow` hoặc `litRatio`; cây vẫn phải là thứ sáng nhất |

## 16. Câu hỏi mở (đã có mặc định, không chặn việc implement)

| # | Câu hỏi | Mặc định đang dùng |
|---|---------|--------------------|
| 1 | Biển LED xếp vòm trên ngôi sao + tên bên phải + trái tim bên trái, hay một dòng thẳng? | Vòm + tên bên cạnh ngôi sao |
| 2 | Chữ nào chập chờn? Chữ trong tên có được chập chờn không? | `r` (Merry), `t` (Christmas), `y` (Nguyệt, kiểu nhẹ, không tụt sâu) |
| 3 | Có biển tên gỗ ở chân mỗi công trình không, ghi gì? | Có: "Thăng Long Capital", "Đại học FPT", "Đại học Công đoàn", "Tây Hồ Riverview", "Homestay". Tắt bằng `backdrop.showLabels = false` |
| 4 | Công trình hiện theo cảnh đêm (cửa sổ sáng, tuyết phủ) hay sáng như ảnh ban ngày? | Cảnh đêm, màu vật liệu theo ảnh |
| 5 | Căn phòng homestay giữ y nguyên ảnh hay thêm chút Giáng sinh (dây đèn, cây thông nhỏ)? | Giữ y nguyên ảnh |
| 6 | Ảnh trong `assets/inbox` là của bên thứ ba (Google Maps, Cafeland, quảng cáo Cityhouse) mà repo public. Có commit không? | Không commit: thêm `assets/inbox/` vào `.gitignore`; spec đối chiếu ảnh chỉ chạy máy cục bộ |
| 7 | Chạm vào công trình có hiện kỷ niệm (ảnh, lời nhắn) không? | Không, chỉ là phông nền |
| 8 | Đặt FPT, Công đoàn, homestay trên đồi tuyết cao (1.5–2.4 m) để nhô khỏi cây? | Có |

## 17. Ghi chú implement

_Gom từ `docs/plans/16-notes/*.md` sau vòng tích hợp (track A, 2026-12-22). Các file notes riêng đã xoá; nội dung nằm nguyên ở đây._

### 17.1 Track A – khung vòng nền, biển LED, vòng tích hợp (Opus)

**File.** `src/scene/landmarks/{layout,index,led-config,led-dots,led-flicker,led-sign}.ts`; sửa `world.ts`, `main.ts`, `debug-api.ts`, `content.ts`, `types.ts`, `loader.ts` (`loadFont(spec, text?)` để nạp subset tiếng Việt). Test: `tests/unit/{landmark-layout,landmark-kit,led-dots,led-flicker}.spec.ts`, `tests/e2e/landmarks.spec.ts`.

**Registry.** `import.meta.glob` với danh sách 5 file cụ thể (eager): file chưa có thì dùng khối tạm xám, không phải sửa gì khi builder gộp vào. Builder ném lỗi hoặc `SLUG` sai tên file cũng rơi về khối tạm (`console.warn`).

**Biển LED.**
- Vẽ từng ký tự lên canvas nháp ở vị trí của nó trong cả chuỗi (độ rộng tiền tố, giữ kerning), ghép vào một mặt nạ alpha + chủ sở hữu theo điểm ảnh, rồi lấy mẫu lưới so le (`led-dots.ts`, thuần). Kết quả ≈ 1 490 chấm, 1 draw call (`Points`).
- Dòng 1 được co theo bề rộng mực (±3.05 m), tên căn giữa khung theo hộp bao mực (cả mũ và dấu nặng của "ệ").
- Chữ chập chờn: `r` (Merry), `t` (Christmas), `y` (Nguyệt, kiểu nhẹ), seed `0x51a7`, `0x2c4e9`, `0x7d13`. Reduced motion: mọi mức = 1, tim đứng yên.
- **Lệch plan:** cường độ dòng tên 1.15 → **1.4** (nét script mảnh nên ít chấm, ở 1.15 tên mờ hơn hẳn dòng 1).
- **Bẫy font:** stylesheet Google Fonts được nạp `media=print` rồi đổi sang `all` khi load; `@font-face` chỉ vào `document.fonts` sau một lần tính lại style, nên `fonts.load()` gọi sớm trả `[]` ngay và biển LED bị vẽ bằng font dự phòng (sans). Sửa: ép `getComputedStyle`, lặp `fonts.load` tới khi có một FontFace "Dancing Script" ở trạng thái `loaded` (tối đa 3 s), nếu không thì dựng tạm rồi dựng lại một lần khi font về (theo dõi ≤ 30 s). `document.fonts.check()` trả `true` cả khi font chưa từng được khai báo, nên debug `fontOk` kiểm thêm trạng thái FontFace.

**Vòng tích hợp: thay đổi sau khi gộp 5 builder** (track A được sửa `kit.ts` ở bước này):
1. *Biển tên chồng nhau* (FPT với Công đoàn, Riverview với Homestay): hai ô kề nhau đặt biển tên ở cùng một chỗ trên màn hình khi nhìn giữa hai ô. Sửa: kit đặt 16 tam giác biển tên **đầu** buffer, `LandmarkBuild.setLabelVisible(on)` ẩn bằng `drawRange.start`; `index.ts` chỉ hiện biển tên của ô lệch ≤ 24° so với chính diện (và ô đang `isolate`). Không thêm draw call, không đổi shader. `plateX` bị kẹp về ±2.5 (ở 2.75 biển "Tây Hồ Riverview" bị cắt mép phải trên 430 px).
2. *Ụ tuyết trông như bàn đá phẳng màu nhạt, liền thành một dải*: `mound()` mới 112 tam giác (16 đoạn: mặt trên + gờ bo + vai + chân rộng), bán kính chân lắc nhẹ theo seed (không vượt đường cắm biển tên), màu đêm tối và xanh hơn: mặt `#b4c1e4`, vai `#8a9acb`, chân `#5a6a9e` (`LANDMARK_SNOW` của mái nhà giữ nguyên). `LANDMARK_MOUND_TRIANGLES` 84 → 112; mọi công trình vẫn trong ngân sách.
3. *Homestay tối*: `ROOM_GLOW` tường cam 0.22 → 0.4 trong `homestay.ts`.
4. *Nhận ra công trình ở chính diện*: đã duyệt ảnh 430×932 của 6 ô. Cây che phần giữa-thấp như §2.3 dự kiến, nhưng hai cánh và phần trên cao của từng công trình (tháp đôi Thăng Long, mặt bàn cờ + chữ "FPT UNIVERSITY", khối vàng + biển tím Công đoàn, chữ "RIVERVIEW" + hai tháp, căn phòng tường cam) đều lộ rõ; ở ±18° thì thấy gần trọn. Không phóng to, không làm mờ cây (phương án (c) tốn fill-rate và làm cây kém nổi).
5. Ghi chú của builder cho track A: `box({ glow })` cũng làm tuyết trên mái phát sáng theo (ở mức glow thấp không thấy, giữ nguyên); `text()` bắt đầu kệ ở `shelfX = 16`, chữ rộng hơn ≈ 1 000 px sẽ xuống kệ hai. Một số đặc điểm checklist nằm trong core thay vì `detail` (§4.1 thắng §7/§10): giữ nguyên.

### 17.2 Ghi chú implement – Thăng Long Capital (track B1, plan 16 §6)

> Opus, 2026-12-22. File: `src/scene/landmarks/thang-long-capital.ts`, test `tests/unit/landmark-thang-long-capital.spec.ts`.

#### Số liệu

| Mục | Giá trị |
|-----|---------|
| Tam giác (tier high, không biển tên) | **1 332 / 1 900** (core 1 012, detail 320) |
| Tam giác có biển tên | 1 348 (core 1 028) |
| Tỉ lệ core | 0.76 (yêu cầu ≥ 0.75) |
| Draw call | 1; `checkLandmark` rỗng trên cả 3 tier; `__harness.problems = []` |
| Đỉnh cao nhất | 6.75 m (khối kỹ thuật trên cánh trái tháp A) |
| Đỉnh có `aGlow > 0` | ≥ 600 (test kiểm) |

#### Góc chụp đã dùng

- App: mặc định harness, 430×739 → `docs/screenshots/landmark-thang-long-capital-app.png`.
- Low tier: `&tier=low`, 430×739 (chỉ xem, không commit).
- Đối chiếu ảnh gốc: `&daylight=1&view=photo&az=-12&el=-14&dist=9.5&ty=3.5`, 900×640 → `docs/screenshots/landmark-thang-long-capital-day.png`.
  Góc gợi ý trong plan (`el=-8&dist=9&ty=3.4`) gần như nhìn thẳng, không có hiệu ứng ngước lên như Street View; khi dò chi tiết đã dùng thêm `el=-22&dist=7.5&ty=3.6`.
- File `.pair.png` (có ảnh gốc) chỉ nằm trong `test-results/landmarks/`, không commit.

#### Checklist đặc điểm nhận diện (đối chiếu `.pair.png`)

| # | Đặc điểm | Kết quả | Nhận xét |
|---|----------|---------|----------|
| 1 | two white towers flanking the centre | ✔ | Tháp A (x −3.35…−1.35) và tháp B (x ≈ 1.1…3.4) đứng ở hai cánh, tháp A to và gần hơn; giữa chỉ có khối đế. |
| 2 | dark balcony slot down the middle of each tower | ✔ | Khe giữa tối (`SLOT`) có cột cửa sổ + cột ban công; mỗi cánh có thêm dải ban công xám chạy suốt chiều cao như ảnh. |
| 3 | uneven notched crown | ✔ | Cánh trái 6.05 (+ khối kỹ thuật 6.2), cánh phải 5.8, khe 5.55; tháp B 5.85 / 5.6 / 5.35. |
| 4 | dark glass podium with white piers | ✔ | Khối đế kính `PODIUM` 3 hàng ô kính, 9 trụ trắng. |
| 5 | lit shop strip with red and green signs | ✔ | Dải cửa hàng sáng ấm; biển đỏ (quán cà phê) dưới cánh trái, biển đỏ-trên-xanh dưới cánh phải tháp A, biển đỏ nhỏ bên phải. |
| 6 | right tower set back and rotated | ✔ | `push(2.2, 0, −0.55, −28)`; thấy cả mặt trước có khe và mặt hông (dải ban công + 2 cột cửa sổ). |
| 7 | street trees and white globe-cluster lamps | ✔ | 5 cây có tuyết trên tán, 2 cột đèn xanh lá với 7 quả cầu trắng sáng; nhìn rõ ở ảnh app. |

#### Chỗ làm khác công thức và lý do

1. **Mặt tiền mỗi cánh tháp** (thay cho lưới 3 × N cửa sổ): ảnh gốc cho thấy mỗi cánh là một dải trắng ngoài cùng có **một** cột cửa sổ, rồi một dải ban công lõm chạy suốt chiều cao, rồi vây trắng sát khe. Lưới 3 cột trông như cao ốc văn phòng nên đã đổi thành `wingFront()`: 1 cột cửa sổ + dải ban công (ô tối trên nền xám `RECESS #8b949d`, khe giữa các tầng đọc thành mép sàn sáng). Rẻ hơn công thức (~84 tam giác/cánh thay vì 126).
2. **Khe giữa**: 1 cột cửa sổ + 1 cột ban công (`slotFront()`) thay vì 2 cột ban công, đúng như ảnh (giữa có một cột cửa sổ trên tường trắng và một cột ban công).
3. **Mặt hông tháp B**: dải ban công + 2 cột cửa sổ thay vì lưới 4 cột, theo phần mặt hông thấy trong ảnh.
4. **Thêm** 2 cột cửa sổ ở mặt hông phải tháp A (mặt +X). Ảnh Street View không thấy mặt này nhưng điện thoại thấy nó khi cây xoay; phối cảnh trên cafeland cho thấy mặt hông có cửa sổ. Cũng giúp tỉ lệ core đạt ≥ 0.75.
5. **Biển hiệu dời ra cánh**: biển đỏ-xanh từ x ∈ [−1.25, −0.45] sang [−2.05, −1.4]; biển đỏ nhỏ từ [1.6, 2.2] sang [2.3, 2.9]. Lý do: §2.3 – vùng |x| < ~1.7 ở chân bị cây che khi nhìn chính diện; vị trí mới cũng khớp ảnh (biển đỏ-xanh nằm dưới cánh phải tháp A).
6. **Cột đèn** dời từ x = ±1.55 sang ±2.45 (cùng lý do cây che), quả cầu r 0.055 → 0.07 cho dễ thấy ở cỡ điện thoại.
7. **Cây**: công thức đặt tán ở z = 1.6–1.7 với r = 0.42 nên đỉnh tán ra ngoài `|z| ≤ 1.95`, và cây ở x = −3.3 ra ngoài `|x| ≤ 3.6` → `checkLandmark` báo lỗi. Đã đặt tại (−3.1, 1.45), (−1.75, 1.5), (0, 1.5), (1.75, 1.5), (3.05, 1.4). **Bug của công thức §6, không phải của kit.**
8. **Tháp B** dời `push` x từ 2.35 → 2.2 để hai tháp gần nhau hơn một chút như ảnh (góc trong ở x ≈ 1.08, vẫn > 1.0 theo test; góc xa ở x ≈ 3.39).

#### Khác biệt còn lại so với ảnh (chấp nhận)

- Trong ảnh hai tháp gần nhau hơn nhiều; ở đây khoảng hở giữa giữ ≥ 2 m vì cây che vùng giữa (§2.3) và test yêu cầu không có gì cao ở |x| < 1.0.
- Ảnh chụp ban ngày, mùa hè với cây lá rộng xanh tươi; mô hình là cảnh đêm Giáng sinh, tán cây low-poly có tuyết.
- Khối đế giữa hai tháp trong ảnh thấp hơn và lùi sau (có lan can kính); ở đây giữ một khối đế liền vì phần giữa bị cây che.

#### Kit

Không thấy bug trong `kit.ts`. Chỉ có lưu ý: `blob` 5 cạnh có đỉnh ở góc 0° (+Z) nên tán cây nhô ra đúng `r` theo +Z; công thức trong plan không tính phần này.

### 17.3 Ghi chú implement – ĐH FPT Hòa Lạc (`fpt-university`, track B2)

> Opus, 2026-12-22. File: `src/scene/landmarks/fpt-university.ts`, `tests/unit/landmark-fpt-university.spec.ts`.
> Ảnh render: `docs/screenshots/landmark-fpt-university-app.png` (điện thoại 430×739, đêm), `docs/screenshots/landmark-fpt-university-day.png` (daylight, góc giống ảnh gốc).

#### Số liệu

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

#### Checklist đặc điểm nhận diện (đối chiếu `.pair.png`)

1. ✔ `white checkerboard of solid modules and dark voids, offset every floor` – mô-đun trắng nhô ra 0.14 m xen kẽ ô rỗng lõm, lệch một ô mỗi tầng; đọc rõ cả ở cỡ điện thoại.
2. ✔ `a small tree in the voids` – mỗi ô rỗng có một bụi cây xanh (2 tam giác) sau lan can ban công; bị bỏ trên tier low (detail) như §7 bước 4.
3. ✔ `stepped silhouette peaking at seven floors on the left` – dáng 4 → 5 → 6 → 7 (đỉnh, cột 6–11, lệch trái) → 6 → 5 → yên ngựa 4 → 5 → cánh phải 7, khớp đường mái trong ảnh.
4. ✔ `trees and railings on the roof terraces` – lan can xám dọc mép mọi bậc mái (core) và một cây nhỏ phủ tuyết mỗi hai cột (detail).
5. ✔ `glass entrance void at ground level` – sảnh kính hai tầng ở cột 8–10 dưới đỉnh, ba cột trắng mảnh, sảnh sáng ấm và mái đỏ bên trong như ảnh.
6. ✔ `right wing with an exposed zig-zag staircase` – hốc xám lõm ở mép trái khối 7 tầng bên phải, cầu thang trắng hai vế zig-zag từ mái tầng 5 lên mái tầng 7, dầm trắng trên đỉnh; khối phải có tầng 5–7 đua ra ở cột cuối như ảnh.
7. ✔ `orange FPT UNIVERSITY letters on a red-brick plaza` – chữ cam viền cam đậm đứng rời trên bệ xám, sân gạch là tấm dày 6 cm nên mép đỏ vẫn thấy khi nhìn từ dưới đồi.
8. ✔ `row of palm trees in front` – 6 cây cọ (thân mảnh, tán 6 lá rủ hai mặt) giữa chữ và toà nhà; nằm trong core nên còn trên tier low.

#### Làm khác công thức §7 và lý do

- **24 cột × 0.30 m thay vì 18 cột × 0.40 m; tầng 0.31 m thay vì 0.44 m.** Ảnh gốc rộng khoảng 30 mô-đun và cao 7 tầng (tỉ lệ ≈ 4.3 : 1), mô-đun gần vuông. Công thức cũ cho tỉ lệ 2.3 : 1 (cao gấp đôi so với ảnh) và chỉ 18 ô mỗi hàng, nên bàn cờ thưa và dáng bậc thang bị dựng đứng. Bản mới rộng 7.2 m, cao 2.17 m (3.3 : 1): vẫn phóng cao một chút để nổi trên cây, mô-đun gần vuông như ảnh. `FPT_HEIGHTS` đo lại từ đường mái trong ảnh: `[4,4,5,5,6,6,7,7,7,7,7,7,6,6,5,5,4,5,5,5,7,7,7,7]`.
- **Cầu thang không phải "cột 13, thân 2 tầng".** Trong ảnh cầu thang nằm ở hốc lõm phía trên mái tầng 5, ngay bên trái khối 7 tầng, chỉ cao hai tầng. Dựng theo ảnh: `FPT_STAIR_COLUMN = 19`, thân cột vẫn là bàn cờ tới tầng 5, phía trên là hốc xám lõm (`z ≤ -0.22`) với hai vế thang zig-zag. Ảnh cho thấy một vế chéo xuống phải; vế thứ hai quay ngược để đúng mục "zig-zag" của checklist.
- **Thêm phần đua ra** (`FPT_BOTTOMS`: cột 23 bắt đầu từ tầng 4) vì ảnh thấy rõ các tầng trên của cánh phải nhô quá phần chân.
- **Sảnh rộng 3 cột** (8–10, tầng 0–1 = 6 ô) thay vì 2 cột (4 ô), theo bề ngang khoảng hở trong ảnh.
- **Màu:** `VOID #33403b`, `VOID_GLASS #46555c`, `PLANT #4a9152`, `BRICK #bf6f55`, `STAIR_BAY #a7aeb3`. Lấy mẫu từ ảnh: ô rỗng trung bình `#5e6f67`, sân `#bc8b75`. Bảng màu cũ cho ô rỗng gần đen tuyền và sân đỏ quá gắt so với ảnh.
- **Sân gạch là `box` dày 0.06 m** (không phải `quad` ở y = 0.03): camera điện thoại nằm thấp hơn mặt đồi nên `quad` phẳng không thấy được.
- **Chữ** rộng 2.3 m, cao 0.4 m, `resolution: 380` (plan: 2.4 × 0.34 @ 400) để chữ to hơn mà tấm canvas vẫn còn chỗ cho biển tên (chữ 874×152 px, biển tên xuống kệ thứ hai ở y = 156, hết ở 242 ≤ 256).
- **Cây cọ thuộc core, không thuộc `detail`.** §7 bước 10 đặt cọ trong `detail`, nhưng §4.1 yêu cầu mọi đặc điểm trong checklist nằm ngoài `detail`. Chọn theo §4.1 cho cọ (rẻ: 6 × 32 tam giác). Cây trong ô rỗng và cây mái vẫn là `detail` như §7 bước 4 và 6. Trên tier low, mục 4 chỉ còn lan can, còn mục 2 thì mất hẳn. Điều phối viên có thể chọn lại nếu muốn tuân §4.1 tuyệt đối.
- **Cọ có tán 6 lá rủ hai mặt** thay cho nón ngược (nón ngược nhìn từ dưới giống cái phễu). Thêm 3 cây tán tròn phủ tuyết trước cánh phải (detail) như hàng cây trong ảnh.

#### Unit test (khác §7)

- `FPT_HEIGHTS.length === 24` (không phải 18), `max === 7`, tổng bề ngang 7.2 m. Kiểm thêm: đỉnh 7 tầng nằm bên trái tâm, cánh phải cao 7 tầng, có yên ngựa thấp hơn 6 tầng.
- Kiểm `fptCells()`: không giao nhau, đúng tính chẵn lẻ, không ô nào trong sảnh, dưới `FPT_BOTTOMS` hay trên `FPT_HEIGHTS`, tổng = Σ(H − B) − ô sảnh.
- Đỉnh core từng cột lấy theo **tam giác cắt qua đường tâm cột**, không theo đỉnh nằm trong dải x: mô-đun và khối lõi có đỉnh đúng ở biên cột, nên lọc theo dải x sẽ bỏ sót chúng. Bỏ qua cột cầu thang (dầm trên đỉnh cao tới tầng 7).

#### Kit

Không thấy lỗi trong `kit.ts`. Một lưu ý cho track A: `text()` bắt đầu kệ ở `shelfX = 16`, nên chữ rộng hơn khoảng 1 000 px sẽ đẩy biển tên xuống kệ hai. Công trình nào có chữ cao hơn khoảng 166 px sẽ làm biển tên tràn và bị vẽ thành tấm phẳng (kit có `console.warn`).

### 17.4 Ghi chú implement – Track B3: Trường ĐH Công đoàn (`dai-hoc-cong-doan`)

> Opus, 2026-12-22. File: `src/scene/landmarks/dai-hoc-cong-doan.ts`, test `tests/unit/landmark-dai-hoc-cong-doan.spec.ts`.

#### Số liệu

| Mục                                 | Giá trị                                                            |
| ----------------------------------- | ------------------------------------------------------------------ |
| Tam giác (high/mid), không biển tên | **697** / ngân sách 1 400 (biển tên +16 → 713)                     |
| Tam giác core (low)                 | **495** (71 % tổng; yêu cầu ≥ 60 %)                                |
| Draw call                           | 1 (`__harness.drawCalls = 1`)                                      |
| `checkLandmark`                     | `[]` trên cả 3 tier, có và không có biển tên                       |
| `baseHeight`                        | 2.05 (LIFT 1.5)                                                    |
| Điểm cao nhất                       | 6.75 m tính từ mặt đất (gờ mái cánh trái, đúng `LANDMARK_MAX_TOP`) |

#### Ảnh chụp (harness §4.6, dev server cổng 5213)

| Ảnh                                                    | Tham số                                                           |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| `docs/screenshots/landmark-dai-hoc-cong-doan-app.png`  | mặc định, 430×739 (góc nhìn điện thoại)                           |
| `docs/screenshots/landmark-dai-hoc-cong-doan-low.png`  | `&tier=low`, 430×739                                              |
| `docs/screenshots/landmark-dai-hoc-cong-doan-day.png`  | `&daylight=1&view=photo&az=14&el=-4&dist=9&ty=4.3`, 900×640       |
| `docs/screenshots/landmark-dai-hoc-cong-doan-side.png` | `&view=photo&az=55&el=8&dist=11&ty=3.5`, 900×640 (đêm, nhìn chéo) |

Ảnh ghép `.pair.png` chỉ nằm trong `test-results/landmarks/` (không commit). Góc gợi ý của plan (`az=12&el=2&dist=10&ty=4.0`) nhìn hơi cao và xa; `el=-4, dist=9, ty=4.3` gần với ảnh gốc (chụp từ sân, ngước lên) hơn.

#### Checklist đặc điểm nhận diện (đối chiếu `.pair.png`)

1. ✔ `yellow walls` – cả 4 khối tường vàng `#f2c84b`/`#f6d56a`; ban đêm vẫn ra màu vàng mù tạt nhờ `WALL_GLOW` (xem độ lệch 4).
2. ✔ `purple roof letters TRƯỜNG ĐẠI HỌC CÔNG ĐOÀN with diacritics` – chữ tím đặt trên khung đen trên mái khối giữa, đủ dấu (Ư, Ờ, Đ, Ạ, Ọ, Ô, À), đọc được ở cỡ 430 px.
3. ✔ `light-blue recessed entrance, three bays by three floors` – hiên lõm thật 0.4 m, tường xanh nhạt, 3 gian × 3 tầng (cửa đi, cửa sổ sau băng rôn, cửa sổ có lan can), có trần hiên.
4. ✔ `four salmon pillars` – 4 cột hồng `#e9a595` đứng ở mặt tiền, mỗi cột một dải băng dọc xanh như ảnh.
5. ✔ `blue banner across the entrance` – băng rôn xanh "CHÀO MỪNG" chữ vàng ngang hiên, hai logo tròn (trắng/vàng) ở hai đầu như ảnh.
6. ✔ `six dark-blue square windows on the top floor` – 6 cửa sổ vuông xanh đậm ở tầng trên khối giữa (2/6 sáng ban đêm). Ảnh gốc có **6** cửa sổ, plan ghi 5 (độ lệch 1).
7. ✔ `taller left wing with blue glass and a blue poster` – cánh trái cao 4.7 m so với 2.78 m của khối giữa, cửa kính xanh 3 × 6 với gờ ban công và vách đứng (ô cửa sâu như ảnh), pa-nô xanh có 5 vạch trắng ở góc dưới trái; tầng trệt có cửa chớp trắng và bảng tuyển sinh.
8. ✔ `red flag on the right` – cột cờ cao bên phải, cờ đỏ sao vàng vẽ hai mặt; thêm 3 cờ đuôi nheo đỏ dọc lối đi (detail).
9. ✔ `two round trees in front` – hai cây tán tròn (một khối lớn + hai khối nhỏ hai bên, phủ tuyết) ở chỗ giao cánh trái/khối giữa và trước góc phải hiên, đúng vị trí trong ảnh. Nằm trong `detail` theo plan.

#### Chỗ làm khác công thức §8 và lý do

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

#### Test riêng (`tests/unit/landmark-dai-hoc-cong-doan.spec.ts`)

Template §4.5 + `baseHeight ≈ 2.05`; cánh trái (đỉnh core có `x < -1.8`) cao hơn thân khối giữa (đỉnh core có `0.3 < x < 2.4` và `z < 0.3`, tức bỏ chữ mái và khung đỡ đứng ở `z ≥ 0.38`) ít nhất 1.5 m (thực tế 1.92 m); `PILLAR_XS` dài 4, tăng dần, trong `[0, 2.4]`; `ROOF_TEXT` đúng chuỗi và đã NFC; `SIGNATURE` có 9 dòng.

`npm run check` xanh (20 file, 219 test). `npx tsc --noEmit`, `eslint`, `prettier --check` trên 2 file của track sạch.

#### Kit

Không thấy bug. Hai lưu ý cho track A:

- `box(..., { glow })` áp glow cho cả mặt `top` (tuyết trên mái cũng phát sáng nhẹ theo). Ở 0.14 không thấy khác biệt; nếu cần tách thì kit có thể thêm `topGlow`.
- Kệ đầu tiên của canvas bắt đầu ở `shelfX = 16` (chừa ô trắng 12 px), nên một chữ rộng > 1004 px gọi đầu tiên sẽ xuống kệ `y = 16` thay vì `y = 0`. Không gây lỗi, chỉ phí 16 px chiều cao.

### 17.5 Ghi chú implement – Tây Hồ River View (`tay-ho-riverview`, track C1)

> Opus, 2026-12-22. File: `src/scene/landmarks/tay-ho-riverview.ts`, test: `tests/unit/landmark-tay-ho-riverview.spec.ts`.

#### Số liệu

| Mục                                   | Giá trị                                             |
| ------------------------------------- | --------------------------------------------------- |
| Tam giác (tier high/mid, có biển tên) | **1 830 / 1 900**                                   |
| Tam giác core (tier low)              | 1 746 (95 %)                                        |
| Không có biển tên                     | 1 814                                               |
| Draw call                             | 1 (`__harness.drawCalls = 1`)                       |
| `checkLandmark`                       | `[]` trên cả 3 tier                                 |
| Đỉnh có `aGlow > 0`                   | 1 098 (yêu cầu ≥ 400)                               |
| Điểm cao nhất                         | 6.73 m tính từ mặt đất (đỉnh chữ RIVERVIEW), ≤ 6.75 |

#### Góc chụp đã dùng (harness §4.6, cổng 5214)

- App: `node landmark-shot.mjs tay-ho-riverview …-app.png "" 430 739 5214`
- Low: `"&tier=low"` 430×739
- Đối chiếu ảnh: `"&daylight=1&view=photo&az=-32&el=-12&dist=12&ty=3.3"` 900×1200. Góc gợi ý của plan (`az=-28&el=-8&dist=10&ty=3.6`) cắt mất đỉnh tháp ở khung 900×640, nên lùi camera và hạ thấp hơn cho giống góc chụp từ dưới đường của ảnh gốc.
- Thêm hai góc kiểm tra ban đêm `view=photo&az=±60&el=10&dist=16&ty=3` (ứng với lúc vòng xoay công trình ra hai bên cây).

#### Checklist đặc điểm nhận diện (đối chiếu `…-day.pair.png`)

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

#### Chỗ làm khác công thức §9 (và lý do)

- **Thân phẳng tới x = 0** thay vì −0.5, 8 cột cửa sổ `cellW 0.3`, cửa sổ cao 0.12 (ảnh có cửa ban công cao hơn cửa đầu cong). Lý do: ảnh gốc không có khe giữa hai toà.
- **Nẹp đứng** ở x = −2.43 (chỗ nối), −1.82, −1.22 (dày), −0.62, và mép phải −0.035; rộng 0.06–0.10. Công thức gốc chỉ có 3 nẹp 0.05.
- **Khối đế** cao `1.35` (bằng đế đầu cong) thay vì `1.0`, chạy 0…3.0; panel 6 × 4. Ảnh cho thấy đế 5 tầng liền một dải.
- **Toà sau** `x 0.35…2.85`, `y 1.35…5.45`, mặt trước z = −0.25; 7 × 15 cửa sổ; sọc dọc màu `#6e4a33` (sẫm hơn `#b98f62` của plan, vì trong ảnh là khe lõm nâu sẫm); thêm dải lõm `JOINT #9a7552` nối hai toà.
- **Biển RIVERVIEW**: `push(-2.55, 5.8, 0.75, -15)`, rộng 1.4 (plan: `push(-2.6, 5.8, 0.55, 12)`, rộng 1.5). Lý do: (a) yaw âm để biển quay theo đầu cong như ảnh; (b) z = 0.75 để mép mái không che chân chữ khi nhìn từ camera app (camera thấp hơn mái); (c) với vị trí của plan, đầu trái tấm chữ ra ngoài đường tròn `R + 0.05` mà unit test §9 yêu cầu.
- **Thêm** cửa sổ ở hồi phải tháp chính (3 × 18), hồi phải toà sau (3 × 15), panel ở hông khối đế (4 × 4) để góc nhìn ±60° không lộ tường trống.
- Unit test riêng theo §9 đều có: đỉnh core `x < −3.3`; mọi đỉnh core cao > 1 m với `x < −2.45` nằm trong đường tròn `R + 0.05`; điểm cao nhất ở `x < 0` và ≥ 6.5 m; toà sau có đỉnh `x > 1, z < −0.3, y > 5.5`; ≥ 400 đỉnh phát sáng.

#### Vấn đề với kit

Không gặp bug. Ghi nhận nhỏ: `landmark-shot.mjs` cần đường dẫn ảnh gốc tuyệt đối khi chạy trong worktree, vì `assets/inbox/` nằm trong `.gitignore` nên không có trong worktree.

### 17.6 Ghi chú implement – Căn phòng homestay (`homestay`, track C2, plan 16 §10)

Người làm: Opus, 2026-12-22. File: `src/scene/landmarks/homestay.ts`, `tests/unit/landmark-homestay.spec.ts`.

#### Số liệu

| Mục | Giá trị |
|-----|---------|
| Tam giác (tier high/mid, không biển tên) | **800** / ngân sách 1 200 |
| Tam giác có biển tên | 816 |
| Core (tier low) | 743 (≈ 93 %, yêu cầu ≥ 70 %) |
| Draw call | 1 |
| `checkLandmark` | `[]` trên cả 3 tier |
| `baseHeight` | 2.95 (LIFT 2.4) |
| Đỉnh cao nhất | 2.95 + 2.7 = 5.65 m (mũ tuyết trên tường) |

#### Góc chụp đã dùng (harness §4.6, cổng 5215)

- App: mặc định của harness (430×739, camera cách 18.8 m) → `docs/screenshots/landmark-homestay-app.png`.
- Low tier: `&tier=low`.
- So ảnh: `&daylight=1&view=photo&az=0&el=6&dist=8&ty=4.3` (900×640) → `docs/screenshots/landmark-homestay-day.png`. Góc gợi ý của plan dùng được luôn, không phải chỉnh.
- Kiểm thêm: góc ban đêm `&view=photo&az=0&el=6&dist=8&ty=4.3`, và hai góc lệch `az=±35` (khi vòng nền xoay, vật thể được nhìn xiên).

Đã lặp 4 vòng dựng → chụp → so ảnh. Vòng 1: mảng tường ngoài tối 2.7 m bên trái che hốc tắm, sàn vô hình từ góc điện thoại, giường nhỏ và bị khăn che kín mặt trước. Vòng 2: mở mặt trước hốc tắm, thêm tấm sàn dày, giường to hơn. Vòng 3: khăn len thành một dải liền, bình hoa thành dáng bình, dời đèn phải. Vòng 4: chụm bó cỏ lau sang trái để đèn tường phải không bị che khi nhìn từ điện thoại.

#### Checklist đặc điểm nhận diện (đối chiếu `homestay-day.pair.png` và `homestay-app.png`)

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

#### Chỗ làm khác công thức §10 và lý do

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

#### Vấn đề về kit (không sửa kit)

- Không thấy bug.
- Lưu ý cho track A và các builder khác: `aGlow` là `Float32Array`, nên glow 1.4 đọc lại thành 1.3999999. Test kiểu `g >= 1.4` sẽ trượt. Spec của homestay so với ngưỡng có dung sai (`> 1.399`, `> 1.599`).

### 17.7 Ghi chú implement – mâu thuẫn ở acceptance 2 (Opus, 2026-12-22, sửa CI)

- Acceptance 2 ghi "mép dưới của khung tên cao hơn đỉnh ngôi sao", nhưng §5.5, bố cục đã chiếu thử (tên ở y 112–174 px trên 430×739) và câu hỏi mở số 1 (đã chốt "vòm + tên bên cạnh ngôi sao") đều đặt tên **bên phải** ngôi sao, ngang tầm ngôi sao. Ở góc nhìn mặc định thật, tên ở y ≈ 121–164 px, đỉnh sao ≈ 108 px.
- Test cũ chỉ xanh trên mobile-chromium vì `skipStart()` chưa chờ frame: camera còn ở pose intro (xa, cao) khi đo. WebKit trên CI render kịp frame nên đo đúng pose mặc định và đỏ.
- Phương án nhỏ nhất: giữ thiết kế, sửa test theo §5.5. Tên phải nằm bên phải ngôi sao (`name.x > star.right`), không lọt khỏi mép trên, và bắt đầu trên đáy ngôi sao (không tụt xuống thân cây). Vẫn giữ kiểm tra không chạm nút nhạc. Fable cần sửa câu chữ của acceptance 2 cho khớp.
