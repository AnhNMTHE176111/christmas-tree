# 06 · Thiệp: 3D trên cây, overlay đọc, mở khóa thiệp 10

## Mục tiêu
9 thiệp đánh số treo ngẫu nhiên quanh cây, tap để đọc (ảnh + lời chúc, 2 layout), vuốt chuyển thiệp, theo dõi tiến độ, đủ 9 thì ngôi sao sáng và cho phép mở thiệp 10.

## Thiệp 3D (`src/cards/cards-3d.ts`)

### Vị trí
- Seeded RNG (`mulberry32(seed)`, seed lưu state, plan 09). Sinh 9 vị trí:
  - `y` chia đều 9 dải từ `0.22H` đến `0.86H`, mỗi dải jitter ±0.03H, rồi **shuffle** thứ tự id theo RNG (để số không tăng dần theo chiều cao).
  - `θ` = `i * (2π/9) + jitter(±0.25 rad)` để thiệp phân bố đều quanh cây, không chồng.
  - `ρ = r(y) * 1.06` (hơi nhô ra khỏi tán).
  - Kiểm tra khoảng cách tối thiểu giữa 2 thiệp ≥ 0.45 m, nếu vi phạm thì re-jitter tối đa 20 lần.
- Thiệp 10 không có mesh riêng; mục tiêu tap là ngôi sao (plan 04).

### Hình dạng
- `PlaneGeometry(0.34, 0.44)` hai mặt. Mặt trước: canvas texture vẽ lúc init: nền `--cream`, viền vàng 6 px, số thiệp to (Dancing Script 120px) màu `--red`, dưới là chữ nhỏ "thiệp" ; góc có lỗ dây. Mặt sau: hoạ tiết đơn giản (sọc kẻ đỏ-kem).
- Dây treo: `Line` 2 điểm từ mép trên thiệp lên điểm bám trên tán (`ρ*0.8`, `y+0.18`), màu vàng alpha .6.
- Thiệp luôn hơi hướng ra ngoài: `lookAt` điểm `(x*2, y, z*2)`, rồi nghiêng nhẹ 5°.
- Đung đưa: `rotation.z = 0.06 * sin(time*1.3 + phase)`.
- Trạng thái "đã xem": thêm ring glow vàng nhỏ phía sau (sprite additive) + tick nhỏ góc dưới phải (vẽ lại texture với dấu ✓). Chưa xem: pulse nhẹ scale 1↔1.04 mỗi 2 s để gợi ý.
- Hit proxy: `PlaneGeometry(0.5, 0.6)` vô hình, layer PICKABLE, `name = card:<id>`.
- Textures: tạo 1 canvas 512×660 cho mỗi thiệp lúc init (9 textures, chấp nhận được). Dùng `SRGBColorSpace`, `anisotropy 4`.

### API
`createCards3D(content, state): { group, markViewed(id), focusTargetOf(id): {position, normal}, update(time) }`

## Luồng mở thiệp

1. `tap` trên `card:<id>` → `gestures.setMode('locked')`, SFX `tap-bell`.
2. `cameraRig.flyTo` tới điểm cách thiệp 1,6 m theo pháp tuyến của thiệp, pitch giữ nguyên, 900 ms; đồng thời thiệp scale 1→1.35 và xoay quanh trục Y 180° (lật) trong 700 ms.
3. Khi fly xong 60% → mở **card overlay** (DOM) trượt lên từ đáy 400 ms. Thiệp 3D vẫn hiển thị mờ sau panel.
4. Đóng (✕ hoặc swipe xuống trên panel): overlay ra 300 ms → thiệp lật về, scale 1 → `cameraRig.restoreDefault(800)` → `setMode('orbit')`.
5. Vuốt trái/phải trong overlay → chuyển sang thiệp id±1 (bỏ qua 10 nếu chưa unlock, vòng 1↔9): overlay đổi nội dung bằng crossfade 250 ms; camera `flyTo` thiệp mới (600 ms) song song. Không đóng panel.
6. Khi overlay mở lần đầu cho id đó → `state.markCardViewed(id)` → `cards3d.markViewed(id)` → progress chip cập nhật.

## Card overlay (`src/cards/card-overlay.ts`, DOM)

```
┌────────────────────────────┐
│ THIỆP SỐ 3            ✕    │
│ ┌──────────┐  Lần đầu gặp  │   layout 'side' (ảnh trái 42%, chữ phải)
│ │  ảnh 3:4 │  lời chúc…    │
│ └──────────┘               │
│      ‹  3 / 9  ›           │
└────────────────────────────┘

┌────────────────────────────┐
│ THIỆP SỐ 4            ✕    │
│ ┌────────────────────────┐ │   layout 'stack' (ảnh trên 4:3, chữ dưới)
│ │        ảnh 4:3         │ │
│ └────────────────────────┘ │
│ Tiêu đề                    │
│ lời chúc…                  │
│      ‹  4 / 9  ›           │
└────────────────────────────┘
```
- Panel rộng `min(92vw, 420px)`, max-height `82dvh`, phần chữ scroll được nếu dài.
- Ảnh `object-fit: cover`, bo 12px, có khung "polaroid" trắng 6px.
- Trên màn hẹp < 380 px: layout `side` tự chuyển thành `stack` (CSS container query hoặc media).
- Ảnh được `preload` toàn bộ ở màn loading (plan 10) nên mở là có ngay; vẫn có skeleton shimmer nếu chưa decode xong.
- `aria-modal`, focus vào nút ✕ khi mở; `Esc` đóng (desktop).

## Tiến độ & mở khóa thiệp 10 (`card-progress.ts`)
- Progress chip: "Đã mở X/9 thiệp". X = số id ∈ 1..9 đã xem.
- Khi X đạt 9 lần đầu (sự kiện `cardsComplete`):
  1. Đóng overlay nếu đang mở → `restoreDefault`.
  2. Camera `flyTo` nhìn lên ngôi sao (target y = H + 0.2, distance 5.5, 1,2 s).
  3. `star.setUnlocked(true)` (GSAP 1,2 s), SFX `star-shine`, `navigator.vibrate?.([30, 40, 30])`.
  4. Toast "Ngôi sao đã sáng. Chạm vào ngôi sao ✨"; progress chip đổi text.
  5. Trở về default sau 2 s nếu người dùng không chạm.
- Tap ngôi sao khi chưa đủ: ngôi sao lắc (rotation.z ±0.15, 400 ms), SFX `wrong-swipe` nhỏ, toast "Còn N thiệp nữa mới mở được thiệp này".
- Tap ngôi sao khi đủ: camera fly lên đỉnh (distance 3.2), ngôi sao "nở" (scale 1.6 + 200 particle vàng bung ra), overlay thiệp 10 với **layout đặc biệt**: nền gradient vàng-kem, tiêu đề "Thiệp cuối cùng", không có nút ‹ ›, nút ✕ thay bằng "Yêu em ❤" để đóng. Khi mở, chạy confetti CSS nhẹ 3 s phía sau panel.
- Thiệp 10 xem lại được sau khi đã unlock; state `topUnlocked = true` lưu lại.

## State cần (plan 09)
`viewedCards: number[]`, `topUnlocked: boolean`, `seed: number`.

## Acceptance criteria
- [ ] 9 thiệp không chồng nhau, nhìn thấy số rõ ở khoảng cách camera mặc định.
- [ ] Reload trang: vị trí thiệp không đổi (seed cố định).
- [ ] Tap thiệp → camera bay tới, panel mở, nội dung đúng id, layout đúng `side/stack`.
- [ ] Vuốt trái/phải chuyển thiệp vòng tròn 1↔9, bỏ qua 10 khi chưa unlock.
- [ ] Mở đủ 9 → ngôi sao sáng, toast, progress đổi; reload vẫn sáng.
- [ ] Tap ngôi sao trước khi đủ → lắc + toast đúng số còn lại.
- [ ] Thiệp 10 mở với layout đặc biệt; đóng bằng nút "Yêu em ❤".
- [ ] e2e: mở lần lượt 9 thiệp qua debug API + tap toạ độ thật, kiểm tra star unlocked.

## Rủi ro & dự phòng
- Thiệp bị tán cây che khi nhìn từ góc khác: `ρ = r(y)*1.06` + render thiệp sau particle (renderOrder 10) và `depthTest` giữ nguyên; nếu vẫn che, tăng lên 1.1.
- Canvas texture chữ Việt cần font đã load: chờ `document.fonts.ready` trước khi vẽ texture (plan 10 đảm bảo).

## Ghi chú implement (Opus, 2026-12-22, M3)
File: `src/cards/{card-layout,card-texture,cards-3d,card-overlay,card-progress,cards-flow,star-burst}.ts`, CSS ở `src/ui/styles/ui.css`.
- **Vị trí** (`layoutCards(seed)`, hàm thuần, có unit test 300 seed): giữ dải y/jitter/shuffle id theo plan; góc dùng slot `(i·4) mod 9` thay vì `i` — vẫn chia đều 9 góc nhưng 2 dải liền kề cách nhau 160°, vì với `i·40°` gần ngọn cây khoảng cách < 0,45 m. `ρ = max r(y) trên nửa dưới thiệp × 1.06` (`cardRadiusAt`) để mép dưới thiệp không cắm vào váy tầng bên dưới.
- **Draw call**: 9 thiệp = **1 InstancedMesh** (ShaderMaterial 2 mặt; mặt trước lấy từ 1 canvas atlas 3×3 ô 396×512, mặt sau sọc đỏ-kem + viền vàng tính trong shader) + 1 `LineSegments` cho 9 dây + 1 `Points` cho glow "đã xem". Tổng scene 29 → 32 draw call. Mỗi thiệp vẫn có rig `Object3D` thật tên `card:<id>` (userData.pick, hit proxy 0.5×0.6) để picker/`screenPositionOf`/GSAP dùng như plan.
- **Thiệp phía sau cây**: nón bên trong trong suốt ở viền nên thiệp phía sau lộ ra. Shader pha màu thiệp về màu tán tối (`CARD_HIDDEN_SHADE`) theo hướng thiệp so với camera → thiệp phía sau thành bóng tối trong tán. Thêm **pick occluder** (nón vô hình bán kính 0.5R trên layer PICKABLE, `userData.pickOccluder`) — picker dừng khi trúng nó, nên không tap xuyên cây trúng thiệp phía sau.
- **Số thiệp**: Dancing Script 230 px (plan 120 px) màu `--red-deep` có viền — 120 px không đọc được ở khoảng cách mặc định. Texture vẽ ngay rồi vẽ lại sau `document.fonts.load(...)`/`fonts.ready` (timeout 4 s).
- **Khung hình khi mở**: camera nhìn thấp hơn tâm thiệp 0.24 m (`CARD_FOCUS_LOOK_BELOW`) để thiệp nằm nửa trên, không bị panel che; thiệp 10 nhìn thấp hơn ngôi sao 0.7 m (`TOP_FOCUS_LOOK_BELOW`).
- **Mở khóa**: chuỗi ăn mừng chạy **khi đóng thiệp thứ 9** (không đóng ngang thiệp người nhận đang đọc). Nếu reload khi đã đủ 9 mà chưa ăn mừng, `cards.start()` chạy lại chuỗi. Sau khi unlock, prev/next đi vòng 1..10. Chạm bất kỳ trong 2 s chờ sẽ huỷ việc tự quay về.
- **Progress chip** có thêm trạng thái thứ 3 sau khi đọc thiệp 10: "Đã đọc hết 10 thiệp ❤". Chip giữ "Đã mở 9/9 thiệp" trong lúc thiệp 9 còn mở.
- Overlay: `data-testid` theo plan 11 + `card-page`, `card-love` (nút "Yêu em ❤"). Vuốt trái/phải/xuống trên panel dùng `classifySwipe`; phím ←/→/Esc. Nền mờ chỉ là gradient nhẹ ở đáy để thấy thiệp 3D phía sau.
- SFX: `createCardsFlow({ sfx })` có hook `'tap-bell' | 'card-open' | 'star-shine' | 'wrong-swipe'`, M5 chỉ cần truyền hàm phát âm. Ảnh thiệp được "làm nóng" cache ở `cards.start()` (TODO(M5) chuyển sang preload của plan 10).
- Polish để M7: khi nở ở khoảng cách 3.2 m ngôi sao ×1.6 + halo + spot hơi cháy sáng; có thể giảm `STAR_BLOOM_SCALE` hoặc halo lúc mở thiệp 10.

## Ghi chú implement (Opus, 2026-12-22, 10 → 7 thiệp)

- Chủ dự án gửi 7 ảnh thật nên giảm còn **7 thiệp**: 1–6 treo quanh cây, 7 ở ngôi sao. Mọi số "9/10" trong plan này đọc là "6/7". Code lấy từ `CARD_COUNT` / `TOP_CARD_ID` / `HANGING_CARD_COUNT` trong `src/content.ts`; đổi số thiệp lần sau chỉ cần sửa mảng `cards`, `CARD_COUNT` và chữ số trong `startSubtitle`, `fallbackListIntro` (+ `index.html`).
- Góc thiệp: bước slot giữa hai tầng liền kề = số nguyên tố cùng nhau với n gần 4n/9 nhất (`slotStep`): 9 thiệp → 4 (160°) như cũ, 6 thiệp → 1 (60°).
- Ảnh thiệp 7 (đỉnh) được crop sẵn về 4:3 vì thiệp đỉnh luôn dùng layout `stack`.

## Ghi chú QA/perf pass (Opus, 2026-12-22)
- **Thiệp 3D sau panel**: khi overlay mở, thiệp đã lật (mặt sau sọc đỏ/kem, phóng 1.35×) chiếm nửa trên màn hình sau panel. Giờ thiệp đó mờ dần về 0 trong lúc panel trồi lên (`cards3d.setHidden(id, true, CARD_OVERLAY_IN_S)`, nhân vào `aShade` nên dây treo + glow cũng mờ theo); đóng / chuyển thiệp thì thiệp cũ lật về và hiện lại từ 40 % thời gian lật (`CARD_REAPPEAR_*` trong config), lúc mặt sau gần như không còn thấy. `syncFromState()` (debug reset) hiện lại mọi thiệp.
- Backdrop overlay: dim đều (gradient 0.62 → 0.3) + `backdrop-filter: blur(6px) saturate(1.1)`; mờ dần cùng tween opacity có sẵn. Thiệp đỉnh: ngôi sao phía sau giờ chỉ còn là quầng vàng mờ.
- Debug: `__xmas.cardVisibility(id)`. E2e: `card-focus.spec.ts`.
