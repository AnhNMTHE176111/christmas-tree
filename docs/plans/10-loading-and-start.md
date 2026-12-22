# 10 · Loading & start screen & fallback

## Mục tiêu
Không màn hình trắng; preload asset có tiến độ; một tap để vào (unlock audio); thiết bị không WebGL có thông báo tử tế.

## Luồng
1. HTML tải → CSS inline tối thiểu cho `#start` (nền `--bg-mid`, tuyết CSS 40 hạt bằng `box-shadow` animation, logo chữ, thanh tiến độ). Không chờ JS để thấy màn này.
2. JS: kiểm `WebGL2`/`WebGL` khả dụng (tạo canvas thử). Không có → hiện `#fallback`: "Điện thoại này không mở được cây thông 3D. Em thử mở bằng Safari hoặc Chrome mới nhất nhé 🎄" + vẫn hiện danh sách 10 lời chúc dạng text đơn giản (để không mất nội dung).
3. Preload song song (`src/loader.ts`):
   - 10 ảnh thiệp + 4 ảnh quà (`Image.decode()`),
   - fonts (`document.fonts.load('700 1em "Dancing Script"')`, Be Vietnam Pro),
   - BGM (Howler `onload`),
   - Khởi tạo scene (tạo texture, geometry) chạy trong `requestIdleCallback`/chunk nhỏ để không khoá UI.
   - Tiến độ = trung bình có trọng số (ảnh 50%, scene 30%, audio 20%). Cập nhật thanh và số %.
   - Timeout mỗi asset 10 s → coi như xong (không chặn), log warn.
4. Khi ≥ 100%: nút "Chạm để mở 🎄" từ disabled → enabled với pulse. Nếu người dùng tap sớm khi chưa xong → nút hiện "Đang chuẩn bị… 73%" rồi tự vào khi xong (tap đã unlock audio).
5. Tap → `audio.unlock()` → `#start` fade out 500 ms + scale 1.05 → camera intro: từ distance 12, pitch .4 bay về default trong 2 s `power3.out` → bật auto-rotate, hint lần đầu.

## Start screen nội dung (strings.ts)
- Tiêu đề: "Giáng sinh của {recipientName}" (Dancing Script 44px).
- Phụ đề: "Một cây thông, mười tấm thiệp, năm hộp quà."
- Nút: "Chạm để mở 🎄".
- Credit nhạc ở đáy.

## Acceptance criteria
- [ ] Màn start hiện < 300 ms sau khi HTML tải (không phụ thuộc bundle JS).
- [ ] Thanh tiến độ chạy tới 100%, nút bật, tap vào có nhạc và intro camera.
- [ ] Mạng 3G giả lập (Chrome devtools): không màn trắng, vẫn vào được < 15 s.
- [ ] Tắt WebGL (Chrome flag) → fallback text hiển thị đủ 10 lời chúc.
- [ ] e2e: start screen → tap → canvas hiển thị, `__xmas.ready === true`.

## Ghi chú implement (Opus, 2026-12-22, M5 – phần start/loader/fallback, làm trong worktree riêng)

Đã có (chưa nối vào `main.ts`, vì M4 đang sửa `main.ts` song song):
- `index.html`: markup `#start` (`data-testid="start-screen"`) + CSS critical inline (nền gradient `--bg-*`, tuyết CSS 2 lớp 40 hạt bằng `box-shadow` theo `vw/vh`, đồi tuyết mờ, ngôi sao SVG, tiêu đề Dancing Script 44px, thanh tiến độ vàng, nút pill đỏ, credit `data-testid="music-credit"`) và `#fallback` (`hidden`). Màn start vẽ được khi JS chưa tải. Tôn trọng safe-area và `prefers-reduced-motion`. Ảnh: `docs/screenshots/start-screen.png` (đang tải) và `start-screen-ready.png` (nút đã bật).
- `src/ui/start-screen.ts` – `createStartScreen({ recipientName, credit, onTap, reducedMotion })` → `setProgress(p, label?)`, `enableStart()`, `waitForTap()`, `showPreparing(pct)`, `onTap(cb)`, `hide()` (GSAP 500 ms fade + scale 1.05, `power2.in`), `hideNow()` (cho `skipStart`, đồng thời resolve `waitForTap`), `phase()`, `tapped()`.
  - Nút **không** dùng thuộc tính `disabled` khi đang tải, chỉ `aria-disabled="true"` (mờ). Lý do: tap sớm vẫn phải là user gesture để unlock audio. Tap sớm → `onTap` chạy, nút hiện "Đang chuẩn bị… N%" tự cập nhật theo `setProgress`, `waitForTap()` đã resolve nên app tự vào khi tải xong. E2E kiểm `aria-disabled` thay vì `toBeDisabled()`.
  - `onTap` gọi **đồng bộ** trong handler `pointerup` (touch/pen) hoặc `click` (chuột/bàn phím), chỉ 1 lần.
- `src/loader.ts` – `preloadAssets({ images, fonts, audio, tasks, onProgress, timeoutMs })` (không bao giờ reject; trả `{ timedOut, failed }`), `weightedProgress` / `createProgressTracker` (thuần, test được), `settleWithTimeout` (10 s → coi như xong + `console.warn`), `collectImageUrls(content)` (ảnh thiệp + ảnh quà + `extra` là ảnh, đã qua `assetUrl`), `DEFAULT_FONTS`. Fonts tính chung nhóm "assets" 50 %. Nhóm rỗng tính là xong (không có audio vẫn tới 100 %). `tasks` chạy lần lượt, nhường main thread (`requestIdleCallback`/`setTimeout 0`) giữa các task.
- `src/ui/fallback.ts` + `fallback.css` – `hasWebGL(createCanvas?)` (webgl2 → webgl → experimental-webgl, giải phóng context thử), `showFallback({ cards, recipientName })` (thông điệp plan 10 + danh sách 10 lời chúc, cuộn được, ẩn `#start` và canvas).
- `strings.ts` thêm: `startTitlePrefix`, `startSubtitle`, `startButton`, `startLoadingAria`, `fallbackMessage` (câu đúng plan 10; `webglFallback` cũ giờ không dùng nữa, có thể xoá khi nối), `fallbackListIntro`, hàm `startLoadingLabel`, `startPreparingLabel`, `clampPercent`.
- Unit: `tests/unit/loader.spec.ts`, `start-screen.spec.ts`, `fallback.spec.ts`.
- E2E: `tests/e2e/start.spec.ts`, `tests/e2e/fallback.spec.ts` đang `test.skip(true, 'wired in integration')` → **xoá dòng skip khi nối**.

Lệch plan (phương án nhỏ nhất):
- Intro "pitch .4": `PITCH_MAX = 0.35` nên `flyTo` sẽ clamp về 0.35. Giữ nguyên clamp (không đổi config).
- `__xmas.ready` nghĩa là "scene đã dựng + preload xong + đã render frame đầu" (màn start có thể vẫn đang hiện), để `boot()` trong helpers chờ `ready` rồi gọi `skipStart()` như hiện nay. Thêm `__xmas.started()` = đã qua màn start (tap hoặc skipStart).

### Việc integrator cần làm

**`tests/e2e/helpers.ts`**: `boot()`/`waitReady()` đã gọi `skipStart()` + `setAnimationSpeed(8)` sẵn (từ M3) – không cần đổi gì. Chỉ thêm vào `XmasTestApi`:
```ts
  started(): boolean;
```

**`src/main.ts`**:
1. Bỏ hàm local `hasWebGL`/`showFallback`; import:
```ts
import { CAMERA_DEFAULT_PITCH, CAMERA_TARGET } from '@/config';
import { collectImageUrls, DEFAULT_FONTS, preloadAssets } from '@/loader';
import { hasWebGL, showFallback } from '@/ui/fallback';
import { createStartScreen } from '@/ui/start-screen';
```
2. Nhánh không WebGL:
```ts
  if (!canvas || !hasWebGL()) {
    showFallback({ cards: content.cards, recipientName: content.recipientName });
    return;
  }
```
3. Ngay sau đoạn đó (trước khi dựng scene, để thanh tiến độ có JS điều khiển sớm):
```ts
  const start = createStartScreen({
    recipientName: content.recipientName,
    credit: content.music.credit,
    reducedMotion,
    // Synchronous inside the tap's event handler: the only place iOS lets audio start.
    onTap: () => audio.unlock(),
  });
```
   (`reducedMotion` cần được tính trước đoạn này; `audio` là wrapper Howler của plan 08.)
4. Sau khi dựng scene: `rig.setAutoRotate(false)` thay cho `rig.setAutoRotate(!reducedMotion)` ở đầu.
5. Thay khối cuối (`// TODO(M5)` … `app.start(); cards.start(); hint?.schedule(); …ready = true`) bằng:
```ts
  // ---- Start screen gate (plan 10)
  let started = false;
  let skipped = false;
  const enterScene = () => {
    if (started) return;
    started = true;
    rig.setAutoRotate(!reducedMotion);
    cards.start();
    hint?.schedule();
  };
  const toDefault = (duration: number) =>
    rig.flyTo({
      target: CAMERA_TARGET,
      distance: rig.getDefaultDistance(),
      pitch: CAMERA_DEFAULT_PITCH,
      duration,
      ease: 'power3.out',
    });

  // Render behind the start screen from now on: compiles shaders and keeps the canvas warm.
  app.start();
  // Intro start pose (far + high), hidden by the start screen. Zero-duration tween = instant.
  void rig.flyTo({ distance: 12, pitch: 0.4, duration: 0 });

  const loading = preloadAssets({
    images: collectImageUrls(content),
    fonts: DEFAULT_FONTS,
    audio: () => audio.load(), // resolves on Howler 'load' (plan 08)
    tasks: [
      () => app.renderer.compileAsync(app.scene, app.camera),
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    ],
    onProgress: (p) => start.setProgress(p),
  }).then(() => {
    start.enableStart();
    if (debug) debug.ready = true;
  });

  void (async () => {
    await Promise.all([loading, start.waitForTap()]);
    if (skipped) return;
    await start.hide();
    if (skipped) return;
    await toDefault(reducedMotion ? 0.3 : 2);
    if (!skipped) enterScene();
  })();
```
6. Trong `extendDebug({...})` thay `skipStart` no-op bằng:
```ts
      // Hide the start screen instantly, skip the intro, keep audio off (never unlock it).
      skipStart: async () => {
        skipped = true;
        start.hideNow();
        await loading;
        await toDefault(0);
        enterScene();
      },
      started: () => started,
```
   (`start`, `loading`, `skipped`, `started`, `toDefault`, `enterScene` phải khai báo trước `extendDebug`, hoặc chuyển khối `extendDebug` xuống sau bước 5.)
7. Xoá rule `.fallback` và `#start:empty` trong `src/ui/styles/base.css` (không còn dùng); `STRINGS.webglFallback` có thể xoá.
8. Xoá `test.skip(true, 'wired in integration')` ở `tests/e2e/start.spec.ts` và `tests/e2e/fallback.spec.ts`, chạy `npm run e2e`.

## Ghi chú implement (Opus, 2026-12-22, M5 integration – đã nối vào `main.ts`)
- Nối đúng snippet ở trên. `AppAudio` thêm `load()` (resolve khi BGM `load` hoặc lỗi, không reject) để loader tính nhóm audio 20 %.
- **Intro distance**: "distance 12" của plan được thay bằng `rig.getDefaultDistance() × INTRO_DISTANCE_FACTOR (1.45)` (`src/config.ts`). Lý do: khoảng cách mặc định giờ fit theo viewport (≈ 10,3 ở 430×739, ≈ 12,2 ở 430×932), nên 12 gần như không bay. Pitch intro = `PITCH_MAX` (0,35; plan ghi .4 nhưng rig clamp). Tư thế intro được áp lại ở mỗi resize cho tới khi intro chạy, vì `handleResize` của rig clamp distance về `DISTANCE_MAX`.
- `__xmas.ready` = scene dựng xong + preload xong + 2 frame (màn start có thể còn hiện); `started()` = đã qua màn start; `audio()` = `audio.snapshot()`. `skipStart()` không bao giờ unlock audio.
- e2e "tap sớm": giữ request ảnh thiệp bằng `page.route` cho tới khi test thấy "Đang chuẩn bị…", `goto(..., { waitUntil: 'commit' })` (ảnh bị giữ sẽ chặn sự kiện `load`). Trên software GL main thread bị chặn ~8 s lúc dựng scene, nên delay cố định không ổn định.
- `fallback.spec`: skip cả file cho non-Chromium **trước khi** launch, vì cờ `--disable-webgl…` làm WebKit trên Linux CI không launch được.
- Credit nhạc ở màn start dùng `text-wrap: balance` (trước đó rớt "4.0" xuống dòng riêng).

## Ghi chú QA/perf pass (Opus, 2026-12-22)
Số đo trước/sau: `docs/perf-report.md`.
- `boot()` chạy sau frame đầu (`requestAnimationFrame → setTimeout 0`, dự phòng 250 ms): bản build có cache trước đây chạy ~2 s JS trước lần paint đầu nên màn start trống.
- Preload: `ornaments.buildEnv()` (PMREM) → `postfx.warmUp()` (compile **cho render target của composer**: `compileAsync` cũ compile cho màn hình nên mọi program bị link lại đồng bộ ở frame đầu, ~1.8 s; kèm toy + vật liệu giấy bay để lần mở quà đầu không giật, rồi upload mọi texture) → mới `app.start()` + 2 frame. Mỗi bước là một task riêng (loader yield trước mỗi task).
- Nút start chỉ chờ font + ảnh thiệp + scene + nhạc **tối đa 6 s** (`AUDIO_GATE_MS`); quá thì vẫn cho vào, nhạc fade-in khi tải xong (Howler xếp hàng `play`). Ảnh quà tải sau khi nút bật.
- Google Fonts CSS không còn chặn paint (`media=print` → `all`); `loadFont` chờ stylesheet đó trước `document.fonts.load`.
- `hasWebGL()` chỉ nhận **WebGL2** (three r188 không render được WebGL1: trước đây máy chỉ có WebGL1 qua probe rồi crash, giờ ra fallback). Đã thử tạo context thẳng trên canvas thật để bỏ probe, nhưng WebKit (Windows) làm mất context đầu tiên của trang → giữ probe trên canvas nháp; chi phí khởi tạo GPU (~200 ms) chỉ chuyển chỗ chứ không tăng.
- Mất context WebGL (`webglcontextlost`): dừng vòng render, lưu state, hiện ghi chú lịch sự + nút "Mở lại"; `webglcontextrestored` → reload (`src/ui/context-lost.ts`).
- Warm-up chia 2 task (`postfx.warmUp()` cho scene, `postfx.warmUp(warmGroup)` cho mesh quà/thiệp chưa vào scene) để một cú chạm sớm vẫn được xử lý giữa các bước khi GL phần mềm compile chậm.
- Mất context: tự reload khi context về, nhưng tối đa 1 lần / 30 s (`sessionStorage` key `xmas-tree:ctx-reload`); lần sau chỉ hiện lời nhắn + nút "Mở lại", tránh vòng lặp reload trên GPU chập chờn.
