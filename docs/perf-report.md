# Báo cáo hiệu năng & QA (2026-12-22)

Đo trên bản build production (`vite build` + `vite preview`), Chromium headless dùng GPU thật
(`--use-angle=d3d11`, Intel Iris Xe), giả lập iPhone 14 Pro Max (430×932, DPR 3 → app giới hạn 2).
Script: `node scripts/perf-measure.mjs <draw|longtasks|alloc|load|memory> http://localhost:4181/`.
"Trước" = commit `93e72b6`, "Sau" = sau đợt QA/perf này. Số trên iPhone thật sẽ khác: dùng các bảng
để so sánh trước/sau, không phải số tuyệt đối.

## 1. Draw calls & tam giác

`drawCalls` lấy từ `__xmas.perf()` (max trong 1 s, gồm cả các pass bloom/output, ~14–15 draw).
Ngân sách: ≤ 46 ở tier high.

| Cảnh | high trước | high sau | mid trước | mid sau | low trước | low sau |
|---|---|---|---|---|---|---|
| Mặc định (idle) | 43 | **43** | 43 | **43** | 30 | **30** |
| Đang mở thiệp | 36 | 37 | 40 | 38 | 25 | 25 |
| Xé + reveal quà thứ 1 (jumpscare) | 46 | 48 | 46 | 48 | 34 | 35 |
| … quà thứ 2 (bts-tickets) | 50 | 50 | 50 | 50 | 37 | 37 |
| … quà thứ 3 (toy) | 52 | 50 | 52 | 50 | 39 | 37 |
| … quà thứ 4 (jungkook) | 54 | 50 | 54 | 50 | 41 | 37 |
| … quà thứ 5 (chicken-feet) | 56 | **50** | 56 | **50** | 43 | **37** |

Tam giác (high, idle): 90 476 (mid 79 564, low 51 179) — không đổi.

- Trước: mỗi hộp đã mở thêm 2 `THREE.Sprite` (hào quang + icon) = **2 draw / hộp**, nên càng mở
  nhiều quà càng nặng (idle sau khi mở đủ 5 hộp ≈ 53).
- Sau: hào quang và icon gom vào 2 `InstancedMesh` billboard (`src/gifts/sprite-batch.ts`, icon dùng
  1 atlas) → **luôn 2 draw** dù mở bao nhiêu hộp; idle khi đã mở đủ 5 hộp ≈ 45.
- Đỉnh 48–50 chỉ xuất hiện vài giây khi xé/reveal (hộp tách thành 3 băng giấy + nắp + thân, mesh quà,
  pháo giấy). Xem mục 8 nếu muốn ép xuống ≤ 46.

## 2. Bộ nhớ (heap JS + `renderer.info`)

| Thời điểm | Heap JS | Geometries | Textures | Programs | DOM nodes | Listeners |
|---|---|---|---|---|---|---|
| Trước — sau khi vào cảnh | 6.20 MB | 29 | 22 | 57 | 103 | 49 |
| Trước — mở/đóng 7 thiệp + 5 quà | 7.76 MB | 64 | 28 | 62 | 320 | 62 |
| Trước — soak 193 s, 8 vòng mở/đóng | 7.99–8.13 MB | 64 | 28 | 62 | 320 | 62 |
| Sau — sau khi vào cảnh | 6.11 MB | 31 | 24 | 40 | 105 | 57 |
| Sau — mở/đóng 7 thiệp + 5 quà | 7.64 MB | 65 | 24 | 40 | 322 | 70 |
| Sau — soak 192 s, 8 vòng mở/đóng | 7.89–8.03 MB | 65 | 24 | 40 | 322 | 70 |

- **Không tìm thấy leak**: sau lần mở đầu (tài nguyên tạo lười: mesh khớp nối của hộp, ảnh quà, ảnh
  thiệp…) mọi con số đứng yên qua nhiều vòng mở/đóng; heap dao động trong biên GC.
- Heap tăng ~0.02 MB/vòng trong soak (trước cũng vậy), không kèm DOM / listener / tài nguyên GPU
  nào → là cache nội bộ của V8 / GSAP, không phải object bị giữ lại.
- Textures 28 → 24: 5 texture icon quà gộp thành 1 atlas. Programs (`renderer.info.programs`)
  trước 57 → 62 khi mở thiệp/quà; sau là 40 từ lúc vào cảnh tới cuối soak — mở thiệp/quà không còn
  phải biên dịch program mới (mục 5).
- Test tự động: `tests/e2e/memory.spec.ts` mở/đóng thiệp + quà 3 vòng và yêu cầu geometries /
  textures / programs / số node DOM **trở về đúng baseline** (baseline lấy sau 1 vòng làm nóng và
  1 vòng quay camera để mọi vật đã được vẽ ít nhất một lần).

## 3. Cấp phát mỗi frame

Heap sampling 5 s ở idle (60 fps): **~818 KB/s** (trước ~762 KB/s, chênh trong sai số lấy mẫu).

- ~90 % là nội bộ three.js (upload uniform, sort danh sách render, `lookAt` của camera) — không tránh
  được nếu không sửa three.
- Code app ≈ 35–75 KB/s, toàn là HeapNumber khi gán số thực vào thuộc tính (`rotation.y = …`,
  `scale.setScalar(…)`). Không có `new Vector3/Matrix4/Color` nào trong vòng frame; `sprite-batch`
  mới cũng không cấp phát (dùng lại ma trận/vector tạm, ghi thẳng vào buffer instance).

## 4. Tải trang

Chromium throttling theo preset DevTools (Fast 4G: 165 ms RTT, ~8 Mbps; Slow 4G: 562 ms, ~1.4 Mbps;
Slow 3G: 2 s, ~400 kbps), cache trống. "Start enabled" = nút "Chạm để mở" bấm được.

| Mạng | First paint trước | First paint sau | Start enabled trước | Start enabled sau | Kẹt? |
|---|---|---|---|---|---|
| Không giới hạn | 2700 ms¹ | **376 ms** | 3049 ms | **2464 ms** | không |
| Fast 4G | 772 ms | **744 ms** | 4813 ms | **4615 ms** | không |
| Slow 4G | 1556 ms | 1564 ms | 13 998 ms | **9423 ms** | không |
| Slow 3G | 4964 ms | 5052 ms | 21 783 ms | 21 744 ms | không (timeout từng mục rồi vẫn mở) |

¹ Trước: toàn bộ boot (context WebGL, PMREM, dựng cảnh) chạy trong cùng task với script, trước
first paint. Sau: boot dời sang sau frame đầu (`requestAnimationFrame → setTimeout`).

Thời gian tới `ready` trên GL phần mềm (swiftshader, 3 lần): trước 3.5–6.4 s, sau 2.5–3.5 s.

Mục tiêu: first paint < 1 s trên 4G ✔, bấm được < 5 s trên 4G ✔ (biên ~0.4 s), Slow 3G không kẹt ✔.

Dung lượng (gzip/br qua mạng) — tổng **2 791 KB**:

| Loại | KB | Ghi chú |
|---|---|---|
| HTML | 4 | |
| CSS | 7 | |
| JS | 234 | three 142 KB, app 55 KB, vendor (gsap+howler) 36 KB |
| Font | 115 | Patrick Hand (tự host) + Google Fonts |
| Ảnh | 828 | WebP, lớn nhất 191 KB (đều ≤ 200 KB); ảnh quà tải **sau** khi nút sáng |
| Nhạc nền | 1 602 | MP3 96 kbps stereo, 136.6 s |

Đã làm:
- **Nhạc nền không chặn quá 6 s** (`AUDIO_GATE_MS`): quá hạn thì nút vẫn sáng, nhạc fade-in khi tải
  xong (Howler xếp hàng lệnh play). Ảnh/font giữ timeout 10 s mỗi mục như cũ.
- **Ảnh quà lazy**: chỉ ảnh thiệp nằm trong gate; ảnh quà tải nền sau khi nút sáng (chỉ cần sau 3
  lần xé).
- **Google Fonts CSS không chặn render** (`preload` + `media="print" onload`), có `<noscript>`;
  loader chờ stylesheet đó trước khi `document.fonts.load` để không báo xong sớm.
- **Boot chia nhỏ**: dựng cảnh → (yield) PMREM env → (yield) compile shader cảnh → (yield) compile
  shader thiệp/quà → (yield) frame đầu. Nút loading vẫn chạy giữa các bước.
- three.js đã tách chunk riêng (cache lâu), Vite tự chèn `modulepreload` cho các chunk; tree-shaking
  three bị giới hạn bởi `WebGLRenderer` (~598 KB min / 146 KB gzip) — không còn gì lớn để cắt.

## 5. Long task & warm-up shader

| Giai đoạn | Trước | Sau |
|---|---|---|
| Boot (trước khi bấm được) | 850, 1270, 62 ms | 485, 637, 92, 204 ms |
| Mở thiệp đầu tiên | — | 69 ms |
| Xé + mở quà đầu tiên (jumpscare) | 166 + 85 ms | **0** |
| Mở quà toy (MeshPhysical compile) | 246 ms | **0** |
| Mở quà jungkook | 70 ms | **0** |
| Đóng thiệp / đóng quà / thiệp thứ 2 | 0 | 0 |

- `postfx.warmUp()` biên dịch sẵn mọi program (đúng render target của composer, vì tone mapping /
  color space phụ thuộc target) bằng `compileAsync` (KHR_parallel_shader_compile nếu có), kể cả các
  vật chưa có trong scene (mesh quà toy, vật liệu băng giấy mờ dần), rồi `initTexture` mọi texture.
- PMREM (`RoomEnvironment`) dời khỏi task dựng cảnh thành một bước riêng.
- Mỗi bước warm-up bị chặn tối đa `WARMUP_MAX_MS` = 4 s: nếu context mất giữa chừng, `compileAsync`
  không bao giờ xong; warm-up chỉ là tối ưu nên boot đi tiếp thay vì giữ nút Start.
- Còn lại: task 485 ms (tạo context WebGL ~200 ms + Howler ~110 ms + dựng cảnh ~65 ms) và 637 ms
  (PMREM, compile đồng bộ bên trong three). Cả hai nằm sau start screen; muốn bỏ 637 ms phải nướng
  sẵn env map thành ảnh (mục 8).

## 6. Bug đã sửa trong đợt này

| Bug | Sửa | Test |
|---|---|---|
| Mở thiệp: mặt sau sọc của thiệp 3D phủ nửa trên màn hình sau panel | Thiệp đang mở mờ dần (`cards3d.setHidden`) khi panel lên, hiện lại khi đóng / chuyển thiệp; backdrop mờ + blur nhẹ | `card-focus.spec.ts`, `robustness.spec.ts` (spam pager) |
| Ẩn tab ngay sau khi xem thiệp/xé hộp có thể mất tiến trình (debounce 50 ms) | `store.flush()` khi `visibilitychange → hidden`, và ngay khi nắp hộp bật | `robustness.spec.ts` |
| Reload giữa lúc xé: "nắp đã bật" có thể chưa ghi | flush khi `markBoxOpened` | `robustness.spec.ts` |
| Mất WebGL context → màn hình đen | `handleContextLoss`: dừng vòng lặp, lưu, hiện lời nhắn lịch sự + nút "Mở lại"; context về thì tự reload (tối đa 1 lần / 30 s để không lặp) | `robustness.spec.ts`, `context-lost.spec.ts` |
| iOS: sau cuộc gọi / Siri, AudioContext "interrupted" không tự chạy lại | Khi tab hiện lại mà context chưa chạy → chờ chạm kế tiếp để resume + phát lại nhạc | `audio.spec.ts` |
| Probe WebGL nhận WebGL1 nhưng three r188 cần WebGL2 → crash thay vì fallback | `hasWebGL()` chỉ nhận `webgl2` | `fallback.spec.ts` |
| Debug `faceObject` trả về trước khi camera thật cập nhật (test chạm lệch trên GL phần mềm) | Chờ 2 frame sau khi bay xong | spam test ổn định 8/8 dưới tải |
| Test drag hint flaky dưới tải (GSAP lag smoothing kéo dài 1.5 s delay khi frame > 0.5 s) | Timeout thực 5 s → 20 s | `hint.spec.ts` |

## 7. iOS Safari — rà soát code

| Hạng mục | Trạng thái |
|---|---|
| `touch-action: none` trên canvas, chặn `gesturestart/gesturechange/dblclick` | ✔ |
| `100dvh` + `env(safe-area-inset-*)`, `overscroll-behavior: none` | ✔ |
| Unlock audio đồng bộ trong cùng tap của nút Start; `Howler.autoSuspend = false` sau unlock | ✔ |
| Resume audio sau gián đoạn (cuộc gọi, Siri, khoá máy) | ✔ (mới: chờ chạm kế tiếp) |
| `navigator.vibrate` luôn qua `?.` / try-catch (Safari không có) | ✔ |
| Mất WebGL context | ✔ (mới) |
| Texture lớn nhất: atlas thiệp 1188×1024, núi 1024×256 — tất cả ≤ 2048 | ✔ |
| DPR giới hạn 2 (mid tier 1.5) | ✔ |
| GPU memory ước lượng ~60–70 MB (render target HalfFloat của composer ở DPR 2 + PMREM ~6 MB) | ổn với 6 GB RAM |

### Chỉ kiểm được trên iPhone thật

1. fps thật & nhiệt: 60 fps ổn định sau 3–5 phút, máy có nóng không, tier có tự hạ không.
2. Audio: nhạc bắt đầu ngay khi chạm Start; công tắc im lặng (ring/silent) có làm câm nhạc không;
   sau cuộc gọi / Siri / khoá màn hình nhạc tiếp tục sau một lần chạm.
3. `backdrop-filter: blur` của panel thiệp có mượt không (Safari tốn GPU cho blur).
4. Xoay máy thật (thanh địa chỉ co giãn, safe area tai thỏ / Dynamic Island) khi đang mở thiệp / xé quà.
5. Vuốt cạnh trái (back) của Safari có cướp swipe xé quà ở mép màn hình không.
6. Mất context thật khi chuyển app nặng rồi quay lại (lời nhắn + nút "Mở lại").
7. Thời gian tải trên 4G/5G thật và khi Safari ở chế độ Low Power / Low Data.
8. Rung: Safari iOS không hỗ trợ `vibrate` → không rung là đúng.

## 8. Ghi chú mức thiết kế (không sửa trong đợt QA)

- **Đỉnh draw call khi reveal 48–50** (> 46): muốn ép xuống có thể (a) gộp `mountains-0/1` thành 1
  mesh, (b) gộp `card-strings` + `light-wire` (cùng `LineBasicMaterial`), (c) ẩn `snow-near` khi panel
  reveal che kín. Mỗi cách −1 draw, đều đổi cấu trúc cảnh nên để chủ dự án quyết.
- **Nhạc nền 1.6 MB** chiếm 57 % dung lượng. Encode lại 64 kbps (~1.1 MB) hoặc mono 80 kbps sẽ giảm
  thời gian bấm được trên 4G thêm ~0.5 s; tuỳ chủ dự án về chất lượng nghe.
- **PMREM 637 ms lúc boot**: có thể nướng env map `RoomEnvironment` thành ảnh nhỏ (~30 KB) và nạp
  như texture.
- **Bay camera bị thay thế**: `rig.flyTo` gọi khi chuyến bay khác đang chạy sẽ huỷ tween cũ và
  promise cũ không bao giờ resolve. Hiện mọi luồng đều chặn input khi `rig.isBusy()` nên chưa gây
  lỗi, nhưng nếu sau này thêm luồng gọi bay song song thì nên resolve promise cũ khi bị thay thế.
