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
