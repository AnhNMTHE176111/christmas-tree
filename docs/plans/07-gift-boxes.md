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

## Ghi chú implement (Opus, 2026-12-22, M4)
File: `src/gifts/{box-layout,gift-textures,gift-boxes,confetti-3d,tear-machine,tear-hint,tear-flow,reveal-host}.ts`, `src/gifts/reveals/{types,index,jumpscare,bts-tickets,toy,jungkook,chicken-feet}.ts`. CSS ở `src/ui/styles/ui.css` (+ token mới trong `tokens.css`).

**Lệch plan (phương án nhỏ nhất):**
- **Góc vòng hộp tính từ góc thiệp 1** (`θ_i = θ_thiệp1 + i·72° + BOX_ANGLE_OFFSET`, offset = 0) thay vì `i·72° + 20°` cố định. Lý do: yaw mặc định = −θ_thiệp1 (seed ngẫu nhiên), nên với góc cố định thì ở góc nhìn mặc định có lúc 1 hộp nằm ngay sau thân cây (không thấy). Neo vào thiệp 1 thì luôn có 1 hộp chính giữa phía trước, 2 hộp ở ±72°, 2 hộp ló ra hai bên thân ở ±144°. Hộp trước nằm thấp hơn thiệp 1 nhiều (thiệp ≥ 0,8 m), không che thiệp (đã kiểm tia pick). Bán kính vòng vẫn 1.9.
- **Khung hình mặc định**: muốn thấy trọn 2 hộp ở ±72° (bề ngang ≈ ±2,2 m) trên màn dọc thì camera phải lùi xa: `handleResize` fit theo `max(cây, CAMERA_FIT_HALF_WIDTH=2.22 m ở độ sâu 0.59 m)`, `CAMERA_FIT_WIDTH` 0.92 → 0.95. Kết quả ≈ 9,9 m ở 430×739 (viewport iPhone 14 Pro Max của Playwright/Safari có thanh công cụ) và ≈ 12,3 m ở 430×932. Vì vậy `DISTANCE_MAX` 10 → **12.5** (plan 05). `CAMERA_DEFAULT_PITCH` 0.028 → 0.1, `CAMERA_TARGET.y` 1.9 → 1.85. Sương (`FOG_NEAR/FAR`) được dời theo khoảng cách fit (main.ts) để cây không bị mờ khi camera lùi.
- **Draw call**: mỗi hộp lúc idle là **1 mesh gộp** (thân + 3 dải giấy + nắp + nơ, dùng chung 1 `MeshStandardMaterial` với atlas hoạ tiết 4×2 ô + vertex color). Chỉ hộp đang được xé mới chuyển sang các phần rời (`setArticulated`), đóng lại thì "bake" lại thành 1 mesh. Bóng/ánh sáng dưới 5 hộp là 1 mesh gộp. Scene 32 → 38 draw call (5 hộp + 1 bóng).
- **Giấy gói = 3 dải ngang quanh 4 mặt** (trên → dưới là thứ tự xé), mỗi dải mang luôn đoạn ruy băng của nó, thay vì 3 tấm phẳng trước/trái/phải: nhìn từ mọi góc hộp đều được gói (hộp phía sau cây quay mặt sau về camera) và từ phía trước thấy rõ từng mảng bay đi. Mở xong: thân hộp trơn (màu giấy tối 22%), nắp mở 110°, nơ bật lên rồi biến mất, ánh sáng + emoji nhỏ của món quà lơ lửng.
- **Tự phát sáng nhẹ** (`BOX_SELF_LIGHT`, chèn vào shader qua `onBeforeCompile`) vì mặt hộp hướng về camera gần như không nhận ánh sáng (đèn ấm nằm trong cây). Không thêm đèn cảnh để mặt đất không sáng thêm.
- Camera khi xé: `GIFT_FOCUS` distance 2.9, target = hộp nâng + 0.08 (plan: 2.0 và +0.25) để hộp nằm trên hint, không bị hint che. Khi reveal: lùi 5.2 m và nhìn thấp hơn 0.45 m để hộp + vật 3D (toy) nằm ở 40% trên, panel ở dưới.
- Hủy (✕) chỉ có trong pha `tearing` (nút ✕ chỉ hiện khi đã có hint) — đơn giản hoá việc huỷ giữa lúc camera đang bay.
- Interface reveal: `mount(container, gift, ctx)` với `ctx = { scene3d, sfx, vibrate, reducedMotion, replay, stage, panel, delay }` (plan ghi `audio`; dùng hook `sfx` giống cards-flow, M5 nối audio). `mount` trả Promise thì host chờ (jumpscare dọa xong mới hiện panel). `replay = true` khi xem lại: jumpscare **không dọa lại**.
- Tap đơn vào hộp chưa mở: hộp lắc nhẹ + toast "Chạm hai lần để mở hộp quà 🎁" (hẹn 380 ms bằng timer thật, huỷ nếu tap thứ hai tới). Không có trong plan, thêm để người nhận biết cách mở.
- Khi tập trung vào hộp: ẩn progress chip (`body.is-gift-focus`), nút ✕ huỷ đặt ở **góc trên trái** để không đụng nút nhạc (M5, góc trên phải).
- Vibrate bọc try/catch (`navigator.vibrate` không có trên iOS Safari).
- Toy: `getToyMesh()` dựng 1 lần, dùng lại (MeshPhysicalMaterial → shader riêng; M5 có thể gọi trước để làm nóng shader). Kéo trên vùng phía trên panel (`.reveal-drag`) để xoay/nghiêng vật.
- Placeholder ảnh quà (picsum) chưa đúng chủ đề (vd. `jumpscare-after` là ảnh rừng) — TODO(owner) như plan 02.

## Ghi chú QA/perf pass (Opus, 2026-12-22)
- Quầng sáng + icon emoji của hộp đã mở: trước là 2 Sprite/hộp (2 draw call mỗi hộp, 5 hộp mở = +10). Giờ Sprite chỉ còn là "rig" cho tween (mọi layer tắt), vẽ bằng 2 `InstancedMesh` billboard (`src/gifts/sprite-batch.ts`, cùng toán học với THREE.Sprite) + 1 atlas emoji (`createGiftIconAtlas`) → +2 draw call cho mọi số hộp. Icon tạo sẵn lúc khởi động (không tạo/upload texture giữa animation mở quà).
- `store.flush()` ngay khi nắp bật: "nắp đã mở ⇒ hộp đã mở" ghi ngay thay vì sau debounce 50 ms (reload/đóng tab đúng lúc đó vẫn giữ).

## Ghi chú implement — làm lại quà 18+ (Opus, 2026-12-22)
Theo phản hồi chủ dự án ("thêm phần đầu dương vật và gân guốc hơn, rõ nét ra, như ảnh upload" + "phải căn giữa màn hình điện thoại"). Thay cho mô tả `CapsuleGeometry` ở bảng trên:
- Hình: `src/gifts/reveals/toy-geometry.ts` dựng bằng code, đứng thẳng (đế phẳng dưới, đầu trên). Thân = mặt quét dọc đường cong hơi cong lên (bán kính `toyRadius(u, φ)`): thuôn nhẹ, gờ niệu đạo mặt dưới, nếp da (bao) + rãnh ngay dưới vành, **vành quy đầu** nhô rõ (xiên: mặt trên lùi hơn mặt dưới), quy đầu tròn có rãnh hãm + khe đỉnh; 5 **gân** (1 nhánh) đắp nổi vào bán kính, mờ dần ở hai đầu; đế loe phẳng. Bìu = 2 thùy ellipsoid nhăn nhẹ, lệch nhau, cắt phẳng ở đế. Gộp 1 mesh `gift-toy`, ~7.2k tam giác, 1 material.
- Material: `MeshPhysicalMaterial` màu da caramel `#c68a62`, clearcoat .15, sheen .35; bỏ emissive hồng. Cảnh đêm tối nên có "đèn studio" (key + fill + spec + rim) cộng vào emissive trong shader (`onBeforeCompile`) — không thêm đèn vào scene (thêm đèn sẽ biên dịch lại mọi material).
- Vị trí: mỗi frame giải điểm trên mặt phẳng đứng cách camera `TOY_FLOAT.fit.distance` (2.4 m, trước hộp → không cắt vào hộp/mặt đất) sao cho tâm vật chiếu đúng **giữa màn hình** khi panel chừa ≥ 25 % chiều cao bên dưới; panel cao hơn thì điểm đích trượt lên liên tục (giữ 25 % đó) tới giữa vùng trống trên panel (`toyTargetY`); scale tự khớp vùng trống (`fit.fillHeight/fillWidth`, có tính wobble + bob). `TOY_FLOAT.height/scale` bỏ. Reveal nhận thêm `scene3d.camera`.
- Sửa (integrate-16): ban đầu vị trí thế giới được lerp (`1 − e^(−7·dt)`) → khi camera đang bay vào mà frame chậm (software GL vài fps, dt bị kẹp 0.1 s) vật trễ sau camera vài giây, tâm lệch ~80 px so với giữa màn hình và e2e fail. Giờ mỗi frame giải lại vị trí từ camera hiện tại (khóa theo màn hình), chỉ làm mượt điểm đích Y trên màn hình và kích thước.
- Test: `tests/unit/toy-mesh.spec.ts` (ngân sách tam giác, hữu hạn, bounds, vành > rãnh, gân, phép chiếu về điểm đích); e2e `gifts.spec.ts` "toy floats centred on 430×932 / 375×667": tâm bbox chiếu trong ±8 % của điểm đích, mọi đỉnh trong màn hình và trên panel trong lúc xoay.

## Ghi chú implement — Jungkook: ảnh thật tách nền + reveal "rút thẻ huyền thoại" (Opus, 2026-12-22)
Theo phản hồi chủ dự án ("tách nền ra, và khi mở ra jungkook thì có hiệu ứng tím lóe sáng đẹp vào, giống như mở card xịn trong các tựa game ấy"). Thay cho mô tả `jungkook` ở bảng trên (ảnh bo góc + 25 tim CSS):
- **Ảnh**: `public/images/gifts/jungkook.webp` = ảnh thật chủ dự án gửi (`assets/inbox/jungkook-source.png`, không commit), tách nền bằng `rembg` + model **BiRefNet-portrait** (ONNX, chạy CPU), matte siết nhẹ (bỏ alpha < 4 %), khử viền xám bằng `pymatting.estimate_foreground_ml`, mờ dần ở mép dưới 13 % / mép trái 5 % (chỗ khung ảnh gốc cắt người) + chừa 3 % trong suốt phía trên tóc. 727×1024, WebP có alpha, ~93 KB (≤ 200 KB nên `assets:optimize` để nguyên). Watermark credit "@ARCHIVFORJEON" giữ nguyên.
- **Reveal** (`src/gifts/reveals/jungkook.ts` + `legend.css`, toán thuần trong `legend-fx.ts`, lớp hạt `legend-canvas.ts`): ~2,45 s rồi idle.
  1. *Gom năng lượng* 0–0,55 s: nền tối tím, quả cầu sáng tím lớn dần ở tâm thẻ, 80 vệt sáng xoắn ốc hút vào tâm, vòng sáng co lại; SFX mới `reveal-legendary` (riser noise + sine 0,55 s rồi hợp âm E trưởng + arpeggio lấp lánh, synth như các SFX khác).
  2. *Bùng nổ* 0,55 s: chớp trắng-tím toàn màn hình, god-ray tím/hồng xoay ngược chiều (vẽ trên canvas, không dùng element khổng lồ để tránh texture lớn trên iPhone), sóng xung kích, 110 tia lấp lánh bay ra (canvas phía trước thẻ), rung.
  3. *Thẻ*: mặt sau (hoạ tiết tím + ✦ vàng) xoay 540° chậm dần rồi lật ra mặt trước, scale có overshoot (`back.out`); khi đáp: tia lấp lánh văng từ mép thẻ, vệt glint quét chéo, 5 sao bật lần lượt, nhãn **SSR** đập vào. Thẻ: viền gradient vàng-hồng-tím xoay (conic xoay bằng transform), nền tím sunburst, foil hologram (`mix-blend-mode: color-dodge`), bảng tên "JEON JUNGKOOK · Huyền thoại · tỉ lệ rơi 0,01%". Đầu/tóc **nhô ra khỏi mép trên** thẻ (`--pop` = 15 % chiều cao thẻ).
  4. *Idle*: thẻ trôi nhẹ, foil quét lặp, hào quang tím thở, god-ray mờ xoay chậm, sao + tim tím/hồng bay lên quanh thẻ (thay 25 tim CSS); thẻ tự nghiêng nhẹ, kéo để nghiêng (parallax: ảnh trượt ngược chiều nghiêng). Tap thẻ → nảy + `tap-bell` + chùm lấp lánh nhỏ.
- `mount` trả Promise, resolve khi thẻ đã đáp (~1,55 s) → panel trượt lên sau màn bùng nổ (giống jumpscare).
- **Vị trí**: khối "thẻ + phần đầu nhô ra" căn **giữa vùng trống** từ mép trên (safe area + padding) tới mép trên panel; panel còn ẩn lúc mount nên đo `offsetTop` bằng cách bỏ `hidden` một nhịp layout với `visibility:hidden`. Rộng ≤ 78 % màn hình, ≤ 360 px, cao ≤ 90 % vùng trống (`legendCardLayout`). Đo lại mỗi 0,25 s (font/viewport đổi).
- **Hiệu năng**: chỉ animate transform/opacity; 2 canvas2D DPR ≤ 2, canvas trước chỉ vẽ khi còn tia; sprite hạt vẽ sẵn 1 lần; vòng frame dùng `scene3d.onFrame` (không rAF riêng), `dt` nhân `globalTimeline.timeScale` để `setAnimationSpeed` của test áp dụng cho cả hạt.
- **Reduced motion**: không canvas, không xoay/lật, không vòng lặp CSS; chỉ nền tối + hào quang + thẻ mờ dần vào 0,45 s.
- **Test/debug**: `.legend[data-phase]` (`charge|burst|card|idle`) + `data-seen`; `legendTime()` trên node gốc (giây GSAP từ lúc mount) để chụp ảnh đúng nhịp. Unit `tests/unit/legend-fx.spec.ts` (timeline, layout 4 cỡ màn, hạt xoắn ốc/burst/drag độc lập frame-rate, alpha, tia); e2e `gifts.spec.ts`: đủ 4 pha, ảnh có alpha (góc = 0, thân = 255), tap nảy, không còn node sau khi đóng, căn giữa ±8 % ở 430×932 và 375×667, reduced motion.

### Ghi chú implement (2026-12-22): chân gà → lẩu ếch

Chủ dự án đổi quà thứ 5 từ "hộp chân gà sả tắc" sang **lẩu ếch**, kèm ảnh thật (`public/images/gifts/frog-hotpot.webp`, 1024², ~192 KB).
Kind đổi `chicken-feet` → `frog-hotpot` (file reveal, icon 🐸, chuỗi phiếu đổi quà). Cách thể hiện giữ nguyên: ảnh + phiếu đổi quà bấm để đóng dấu "ĐÃ NHẬN".
State cũ trong localStorage vẫn an toàn: `giftMap` không khớp content thì được sinh lại từ cùng seed, và vì kind mới đứng đúng vị trí kind cũ nên hộp nào cũng giữ nguyên món quà.

### Ghi chú implement (2026-12-22): chỉnh thẻ Jungkook theo phản hồi

- Title "Jungkook phiên bản giấy" đổi thành "Jungkook". Caption mới: "Jungkook cũng rất yêu em, không thua gì Gấu đâu...".
- Bỏ 5 sao và dòng "Huyền thoại · tỉ lệ rơi 0,01%"; dưới tên chỉ còn "BTS".
- Sửa lỗi vệt sáng trắng chéo đứng yên giữa ngực. GSAP đọc `translateX(-170%)` của CSS thành `x` tính bằng px, nên tween `xPercent -170 → 170` cộng lại thành 0 và vệt sáng dừng ngay giữa thẻ. Tween giờ đặt `x: 0`, nên vệt sáng quét qua hết thẻ rồi ra ngoài. Có e2e kiểm tra vệt sáng đã nằm hẳn bên phải thẻ.
