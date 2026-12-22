# 05 · Camera rig & gestures

## Mục tiêu
Xoay cây bằng 1 ngón, zoom bằng pinch, tap / double-tap vào vật thể, nhận diện swipe 4 hướng (cho xé quà). Cảm giác "nặng tay vừa đủ", có quán tính, không giật.

## Kiến trúc (`src/interaction/`)

### `camera-rig.ts`
- Không xoay camera; xoay `root.rotation.y` (yaw) và nghiêng camera theo pitch giới hạn.
- State: `yaw`, `yawVelocity`, `pitch` ∈ [-0.15, 0.35] rad, `distance` ∈ [4.5, 10], `target` (Vector3).
- Mỗi frame: áp dụng damping `yawVelocity *= 0.92`; `yaw += yawVelocity * dt`; camera position tính từ spherical (pitch, distance) quanh target; `lookAt(target)`.
- API:
  - `rotateBy(deltaYaw)`, `setPitch(p)`, `zoomBy(factor)`
  - `flyTo({ target, distance, pitch, yaw?, duration })` → Promise (GSAP); trong khi fly, gesture bị khoá.
  - `restoreDefault(duration)`.
  - `setAutoRotate(enabled)`; auto-rotate tốc độ 0.08 rad/s, ease in 1 s, tắt ngay khi có pointer down.
  - `isBusy()`.
- `yaw` mặc định quay cây sao cho thiệp 1 hướng về camera lúc vào (plan 06 cung cấp góc).

### `gestures.ts`
Dựa trên **Pointer Events** trên canvas (`touch-action: none`). Không dùng OrbitControls.

Emit sự kiện (EventTarget hoặc mitt-style tự viết):
- `drag { dx, dy }` (1 ngón, sau khi vượt ngưỡng 6 px)
- `dragend { vx }` (vận tốc px/s để tạo quán tính)
- `pinch { scale, center }` (2 ngón; scale tương đối so với frame trước)
- `tap { x, y }` (pointer up trong < 250 ms, di chuyển < 8 px)
- `doubletap { x, y }` (2 tap cách nhau < 320 ms, cách < 24 px) — khi phát doubletap thì **không** phát tap thứ hai; tap thứ nhất vẫn phát (dùng cho feedback nhẹ, không mở gì).
- `swipe { dir: 'up'|'down'|'left'|'right', distance, duration }` (di chuyển ≥ 48 px, ≤ 600 ms, góc lệch ≤ 35° so với trục chính).

Chế độ: `setMode('orbit' | 'tear' | 'locked')`:
- `orbit`: drag→xoay, pinch→zoom, tap/doubletap→picker.
- `tear`: chỉ phát `swipe` và `tap`; drag không xoay cây.
- `locked`: nuốt mọi sự kiện (khi camera đang fly hoặc overlay DOM đang mở).

Chuyển đổi đơn vị: `yaw += dx * 0.0062` (rad/px, điều chỉnh để kéo hết chiều ngang màn hình ≈ 1 vòng rưỡi); `pitch -= dy * 0.0025`; `distance /= pinchScale`.

Hàm thuần `classifySwipe(start, end, durationMs): SwipeDir | null` tách riêng để unit test.

### `picker.ts`
- `Raycaster` với `params.Points.threshold` = 0 (không pick particle), chỉ pick layer `PICKABLE` (layer 1): thiệp 3D, ngôi sao, hộp quà.
- Mọi object pickable có `userData.pick = { type: 'card'|'star'|'box', id }` và `name` dạng `card:3`, `star`, `box:box2`.
- `pickAt(x, y): PickResult | null`; ưu tiên object gần camera nhất; vùng chạm mở rộng bằng cách gắn một `Mesh` vô hình (hit proxy) to hơn 1,4× quanh thiệp và hộp.
- `screenPositionOf(name): {x, y, visible}` phục vụ debug/e2e.

### Điều phối (`src/interaction/controller.ts`)
- Lắng nghe gestures → camera rig / cards / gifts.
- `tap` trên card → `cards.open(id)`; `tap` trên star → `cards.tryOpenTop()`; `tap` trên box đã mở → `gifts.showRevealAgain(id)`; `doubletap` trên box chưa mở → `gifts.beginTear(id)`.
- `tap` vào khoảng trống: không làm gì (không đóng gì, để tránh nhầm).
- Khi overlay DOM mở: `setMode('locked')`; đóng overlay → `orbit`.

## Hint lần đầu
Sau 1,5 s vào scene, nếu `state.seenHint === false` và chưa có drag: hiện hint "Kéo để xoay cây" 3 s (plan 03); bất kỳ drag nào → ẩn + set `seenHint`.

## Acceptance criteria
- [ ] Kéo ngang 430 px xoay cây khoảng 1,5 vòng; thả tay có quán tính giảm dần trong ~1 s.
- [ ] Pinch zoom giới hạn [4.5, 10], không nhảy khi đổi từ 2 ngón về 1 ngón.
- [ ] Tap vào thiệp mở đúng thiệp; tap lệch 10 px vẫn trúng nhờ hit proxy.
- [ ] Double-tap hộp quà không làm xoay cây và không kích hoạt tap-mở thiệp phía sau.
- [ ] `classifySwipe` có unit test cho 4 hướng, quá chậm, quá ngắn, góc chéo 45° trả `null`.
- [ ] Trong khi camera fly, mọi gesture bị bỏ qua.
- [ ] Không xảy ra zoom trình duyệt khi pinch (kiểm trên Safari thật).

## Rủi ro & dự phòng
- Safari phát `pointercancel` khi hệ thống chiếm gesture → xử lý như `pointerup` không tap.
- Hai ngón đặt lệch thời gian → bắt đầu pinch khi pointer thứ 2 xuống, lưu khoảng cách ban đầu lúc đó.

## Ghi chú implement (Opus, 2026-12-22, M2)
- **Khoảng cách mặc định tự fit**: với camera (0, 2.1, 7.2) màn dọc 430×932 chỉ thấy ~2,75 m chiều ngang, cây rộng 3 m bị cắt. `CameraRig.handleResize()` tính `fitDistance = max(7.2, R / (0.92·tan(fov/2)·aspect))` (≈ 8,7 trên iPhone 14 Pro Max), kẹp trong [4.5, 10]. `restoreDefault()` bay về khoảng cách này.
- Quán tính: `yawVelocity *= 0.92^(dt·60)` (không phụ thuộc fps). `dragend.vx` (px/s) × `YAW_PER_PX` = rad/s.
- `swipe` được phát ở cả chế độ `orbit` và `tear` (controller chỉ chuyển tiếp khi `tear`); `drag/pinch/doubletap` chỉ phát ở `orbit`. Ở `tear`, double-tap được phát thành `tap` thứ hai.
- Desktop: chuột trái kéo = drag 1 ngón; con lăn = `pinch` với `scale = exp(−deltaY·0.0012)`; chặn context menu.
- Picker: chỉ raycast layer 1 (`LAYER_PICKABLE`), hit proxy là mesh `material.visible=false` trên layer 1 (camera không render layer 1). Helper `addHitProxy(parent, 'box'|'sphere', size, scale=1.4)` cho thiệp/hộp ở M3/M4. `screenPositionOf().visible` = trong khung hình **và** pick tại điểm đó trúng đúng object (không bị che).
- Controller: mặc định tap vào ngôi sao khi chưa có handler M3 → `star.shake()`. M3/M4 gắn logic qua `controller.setHandlers({...})` và `controller.setOverlayOpen(bool)`.
- Hint lần đầu chưa làm (cần state `seenHint` của M3/plan 09); controller có sẵn callback `onFirstDrag`.

## Ghi chú implement (Opus, 2026-12-22, M3)
- Hint "Kéo để xoay cây": `src/ui/hint.ts` (`createDragHint(parent, onDone)`), lên lịch bằng `gsap.delayedCall` 1,5 s, hiện 3 s; `controller.onFirstDrag` gọi `dismiss()`; `onDone` → `store.setSeenHint()`. Không tạo khi `seenHint = true`.
- Picker: hit trúng mesh có `userData.pickOccluder` → trả `null` (chặn mọi thứ phía sau). Plan 06 dùng một nón occluder trong tán; M4 nhớ đặt hộp quà ngoài nón này (bán kính đáy 0.75 m ở y = 0.42).
- Yaw mặc định = `-θ` của thiệp 1 (`rig.setDefaultYaw` + `setYaw` lúc boot).

## Ghi chú implement (Opus, 2026-12-22, M4)
- Khoảng cách mặc định giờ fit cả vòng hộp quà (xem plan 07): ≈ 9,9 m ở 430×739, ≈ 12,3 m ở 430×932; `DISTANCE_MAX` 10 → 12.5; pitch mặc định 0.1; target y 1.85.
