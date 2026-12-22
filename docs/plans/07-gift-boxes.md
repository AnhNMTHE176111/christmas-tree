# 07 · Hộp quà: 3D, double-tap, xé 3 lần, reveal 5 món

## Mục tiêu
5 hộp quà 3D dưới gốc cây. Double-tap → camera zoom vào hộp → hướng dẫn vuốt 3 lần theo hướng → mỗi lần đúng hướng một mảng giấy bay ra → lần 3 nắp bật, quà hiện ra với màn reveal riêng từng món. Mỗi hộp mở đúng 1 lần.

## Hộp quà 3D (`src/gifts/gift-boxes.ts`)

### Vị trí
- 5 hộp trên vòng tròn bán kính 1.9 quanh gốc cây, góc `θ_i = i * 72° + 20°` (lệch để thiệp 1 và hộp không trùng góc), y = 0, mỗi hộp xoay ngẫu nhiên theo seed ±25° quanh Y. Kích thước khác nhau nhẹ: scale 0.9–1.15 theo seed.
- Khi `root` xoay, hộp xoay theo (gắn vào `root`).

### Cấu tạo (Group `box:<id>`)
```
Group box
 ├─ body      BoxGeometry(0.5, 0.4, 0.5)   MeshStandardMaterial(wrapColor, roughness .55)
 ├─ lid       Group tại y=0.4 (pivot ở mép sau để bật mở quay quanh trục X)
 │    └─ lidMesh BoxGeometry(0.54, 0.09, 0.54)
 ├─ ribbonX   BoxGeometry(0.52, 0.42, 0.08) ribbonColor, metalness .3
 ├─ ribbonZ   BoxGeometry(0.08, 0.42, 0.52)
 ├─ bow       2× TorusKnot nhỏ hoặc 2 Sphere dẹt + 1 Sphere tâm (đủ "nơ")
 ├─ wrap[0..2] 3 mảng giấy: PlaneGeometry ôm sát 3 mặt (trước, trái, phải) hoặc 3 dải quanh thân, màu wrapColor sáng hơn 8% có hoạ tiết canvas (chấm bi / sọc) → khi xé thì bay
 ├─ hitProxy  BoxGeometry(0.7, 0.7, 0.7) vô hình, layer PICKABLE, userData.pick = {type:'box', id}
 └─ glow      Sprite vàng nhỏ dưới đáy (ambient occlusion giả + ánh sáng)
```
- Hoạ tiết giấy: canvas 256×256 vẽ chấm bi/sọc/ngôi sao, mỗi hộp một pattern, `RepeatWrapping`.
- Trạng thái:
  - `wrapped` (mặc định): nhún nhẹ scale Y 1↔1.03 mỗi 2,4 s lệch pha, nơ xoay nhẹ.
  - `opened`: nắp mở 110°, 3 mảng giấy ẩn, trong hộp có ánh sáng vàng mờ (sprite) và một icon nhỏ của món quà (sprite ảnh thumbnail hoặc emoji canvas) nhô lên; không nhún.
- API: `createGiftBoxes(content, state)` → `{ group, getBox(id), setOpened(id, kind, animate), update(time) }`.

## Luồng xé (`src/gifts/tear-flow.ts`)

State machine: `idle → focusing → tearing(step 0..2) → opening → revealed → closing → idle`.

1. **Trigger**: `doubletap` trên `box:<id>` với `state.openedBoxes` không chứa id. Nếu đã mở → `showRevealAgain(id)` (bỏ qua bước xé, mở thẳng panel reveal với nút ✕).
2. **focusing**: `gestures.setMode('locked')`; camera `flyTo` target = vị trí hộp + (0, 0.25, 0), distance 2.0, pitch 0.25, duration 900 ms; đồng thời **đưa hộp lên**: tween hộp `position.y → 0.55`, scale ×1.3; các hộp khác fade (material opacity → .25, transparent). Nền DOM mờ `rgba(5,8,25,.55)` fade in. SFX `tap-bell`.
3. **tearing step k** (k = 0,1,2): `gestures.setMode('tear')`. Hiện **hint**: mũi tên SVG 64 px hướng `tearSequence[k]`, animate trượt theo hướng đó lặp 1,2 s; chữ "Vuốt lên / xuống / sang trái / sang phải"; chấm tiến độ ● ● ○.
   - Nhận `swipe{dir}`:
     - Đúng hướng → `wrap[k]` bay ra: tween position theo hướng vuốt (0.9 m) + xoay ngẫu nhiên + rơi (y → -0.6) + fade, 650 ms, `power2.out`; SFX `paper-tear` (pitch biến thể k). Rung `vibrate(20)`. k++ . Nếu k == 3 → `opening`.
     - Sai hướng → hộp lắc X ±6° 350 ms, hint nhấp nháy đỏ 2 lần, SFX `wrong-swipe`, toast ngắn "Thử vuốt theo mũi tên nhé". Không tăng k.
   - `tap` trong lúc tear: không làm gì. Có nút ✕ nhỏ góc trên để **huỷ** (quay về idle, hộp chưa tính là mở; giấy đã xé khôi phục khi quay lại — đơn giản hoá: khôi phục toàn bộ).
4. **opening**: ẩn hint; nắp quay -110° quanh mép sau 500 ms `back.out(1.4)`; nơ bật lên và biến mất; ánh sáng vàng từ trong hộp (sprite scale 0→3, PointLight intensity 0→2 rồi về 0.6); 120 confetti particle (`Points`, màu đỏ/vàng/trắng) bắn lên và rơi 1,8 s; SFX `gift-pop`; `vibrate([40, 30, 60])`.
5. **revealed**: sau 400 ms từ khi nắp mở → gọi `reveals[kind].play(container, gift)` (xem dưới). `state.markBoxOpened(id)` **ngay lúc nắp mở** (để reload không mở lại kể cả thoát giữa chừng). `giftBoxes.setOpened(id, kind, animate=false)` cho trạng thái 3D.
6. **closing**: ✕ trên reveal panel → `reveals[kind].stop()`, panel ra 300 ms, hộp về vị trí/scale cũ, hộp khác opacity → 1, `restoreDefault(800)`, `setMode('orbit')`. Nếu còn hộp chưa mở: toast "Còn N hộp quà nữa 🎁".

Khi cả 5 hộp đã mở lần đầu: toast "Em đã mở hết quà rồi. Giáng sinh vui vẻ ❤" + confetti to hơn 3 s.

## Reveal từng món (`src/gifts/reveals/*.ts`, interface chung)

```ts
export interface GiftReveal {
  mount(container: HTMLElement, gift: GiftContent, ctx: { scene3d: RevealScene3D; audio: Audio }): void;
  unmount(): void;
}
```
`RevealScene3D` cho phép đặt một object 3D nhỏ lơ lửng trên hộp (dùng cho `toy`), còn lại dùng DOM panel glass ở nửa dưới màn hình với tiêu đề (Dancing Script) + caption + nội dung riêng.

| kind | Thể hiện |
|------|----------|
| `jumpscare` | Pha 1 (0–1,5 s): overlay full màn hình đen → ảnh `jumpscare.webp` zoom 1.6→1.0 kèm rung màn hình (CSS shake) + SFX `jumpscare` (âm lượng 0.6, **không** vượt BGM quá nhiều), `vibrate(200)`. Pha 2: fade sang ảnh `jumpscare-after.webp` + panel "BÙM! Đùa thôi mà, đừng giận nha 😝". Tôn trọng `prefers-reduced-motion`: bỏ rung và zoom, chỉ hiện ảnh 0,8 s. |
| `bts-tickets` | 2 thẻ "vé" DOM xếp chồng lệch 6°, tím-đen gradient, chữ: "VÉ MỜI · BTS WORLD TOUR (một ngày không xa)", "Ghế: Cạnh anh", "Ngày: Khi BTS tour lại, mình đi", mã vạch giả vẽ bằng CSS stripes. Tap thẻ → lật xem mặt sau có caption. **Là voucher lời hứa tự thiết kế; không dùng logo/brand thật.** |
| `toy` | Object 3D dựng bằng `CapsuleGeometry(0.09, 0.42)` + 2 `SphereGeometry(0.08)` ở gốc, material `MeshPhysicalMaterial` hồng pastel `#f6a5c0`, clearcoat .6; lơ lửng trên hộp, xoay chậm, wobble nhẹ (`rotation.z = 0.08 sin`); panel caption với nhãn "18+" nhỏ góc. Có thể kéo để xoay vật (reuse drag → rotate object thay vì cây). |
| `jungkook` | Ảnh đứng bo góc (TODO owner), 25 trái tim CSS bay lên liên tục, panel caption. Tap ảnh → ảnh "nhảy" (scale bounce) + SFX `tap-bell`. |
| `chicken-feet` | Ảnh hộp chân gà + thẻ "PHIẾU ĐỔI QUÀ · 1 hộp chân gà sả tắc · Giao tận tay · Không thời hạn" kiểu tem phiếu răng cưa; tap → dấu "ĐÃ NHẬN" đóng dấu đỏ xoay (chỉ hiệu ứng, không lưu). |

Mỗi reveal có SFX riêng nhẹ khi xuất hiện và nút ✕ ở góc trên phải panel.

## Gán quà → hộp
Lần đầu chạy: shuffle 5 `GiftKind` bằng seeded RNG (seed state), lưu `giftMap`. Không ràng buộc thứ tự (chủ dự án muốn "bất kì"). Debug API cho phép ép map để test từng reveal.

## State cần (plan 09)
`openedBoxes: string[]`, `giftMap: Record<string, GiftKind>`.

## Acceptance criteria
- [ ] 5 hộp nhìn rõ dưới gốc cây ở camera mặc định, màu/nơ/hoạ tiết khác nhau, nhún nhẹ.
- [ ] Double-tap hộp → zoom, hộp nổi lên, hint đúng hướng đầu tiên theo `tearSequence`.
- [ ] Vuốt đúng 3 hướng lần lượt → 3 mảng giấy bay đúng hướng vuốt → nắp bật, confetti, reveal đúng `kind` theo `giftMap`.
- [ ] Vuốt sai → lắc, không tăng bước; vuốt chéo 45° không tính.
- [ ] Huỷ giữa chừng (✕) → hộp vẫn `wrapped`, giấy khôi phục, không ghi state.
- [ ] Sau khi nắp mở → reload → hộp ở trạng thái `opened`, tap (đơn) hiện lại reveal, double-tap không vào luồng xé.
- [ ] 5 reveal chạy không lỗi console; `jumpscare` tôn trọng reduced-motion.
- [ ] e2e: ép `giftMap` qua debug API, mở 5 hộp bằng doubletap + swipe tổng hợp, kiểm tra state và text reveal.

## Rủi ro & dự phòng
- Mảng giấy ôm hộp khó khớp hình: dùng 3 `PlaneGeometry` phẳng đặt sát 3 mặt (trước/trái/phải) lệch ra 0.004 để tránh z-fighting; mặt sau không cần vì camera luôn nhìn từ trước khi tear (camera yaw được set hướng vào mặt trước hộp lúc focusing).
- Swipe bị nhận nhầm là drag trong mode `tear`: mode `tear` không emit drag.
- Jumpscare quá mạnh gây khó chịu: giới hạn 1,5 s, âm lượng 0.6, có reduced-motion.
