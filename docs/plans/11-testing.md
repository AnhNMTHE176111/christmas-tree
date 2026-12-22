# 11 · Testing: unit, e2e, debug API

## Mục tiêu

Mọi luồng quan trọng được kiểm thử tự động, chạy local và CI. Opus phải tự chạy xanh trước khi báo xong một milestone.

## Debug API (`src/debug/debug-api.ts`)

Chỉ gắn `window.__xmas` khi `import.meta.env.DEV` **hoặc** URL có `?debug=1` (để e2e chạy trên bản build/preview). Không gắn ở production bình thường.

```ts
interface XmasDebug {
  ready: boolean;                               // scene + content sẵn sàng (sau start screen)
  version: string;
  state: () => PersistedState;
  reset: () => void;
  skipStart: () => Promise<void>;               // bỏ qua start screen + intro camera, tắt audio
  setGiftMap: (map: Record<string, GiftKind>) => void;   // ép map rồi reload state 3D
  openCard: (id: number) => Promise<void>;      // mở overlay thiệp theo luồng thật (camera fly rút ngắn)
  closeOverlay: () => Promise<void>;
  beginTear: (boxId: string) => Promise<void>;  // vào luồng xé như doubletap
  swipe: (dir: SwipeDir) => void;               // bơm sự kiện swipe vào gestures (bỏ qua pointer)
  screenPositionOf: (name: string) => { x: number; y: number; visible: boolean }; // card:3, star, box:box2
  rotateTo: (yaw: number) => void;              // xoay root để đưa object ra trước
  faceObject: (name: string) => Promise<void>;  // xoay cây để object đối diện camera (dùng trước khi tap toạ độ thật)
  perf: () => { fps: number; drawCalls: number; triangles: number; tier: string };
  setAnimationSpeed: (mult: number) => void;    // GSAP globalTimeline.timeScale, e2e đặt 8
  flags: { reducedMotion: boolean };
  landmarks: {                                  // vòng nền quanh cây (plan 16 §5.8)
    list: () => LandmarkDebugEntry[];           // 6 ô theo thứ tự vòng: id, behindness, rise, visible, triangles, placeholder, problems…
    faceLandmark: (id, opts?: { offsetDeg?: number; duration?: number }) => Promise<void>; // xoay để ô nằm ngay sau cây, tắt auto-rotate
    screenRect: (id) => { x; y; width; height } | null;   // hộp bao trên màn hình (CSS px), null khi ẩn
    rectOf: (name: string) => Rect | null;      // hộp bao của object bất kỳ theo tên (vd 'star-mesh')
    signLineRect: (line: 1 | 2) => Rect | null; // hộp bao dòng "Merry Christmas" (1) hoặc tên (2)
    isolate: (id | null, opts?: { daylight?: boolean }) => void;  // chỉ hiện một ô (so màu ban ngày)
    sign: () => { text; dotCount; fontOk; letters: { line; index; char; dots; group; bbox }[] } | null;
    signLevels: () => number[];                 // uLevel[5] hiện tại: 0 = sáng đều, 1–3 = chữ chập chờn, 4 = tim
    setSignTime: (t: number | null) => void;    // đóng băng đồng hồ chập chờn
  };
}
```

Tham số URL của vòng nền (cần `?debug=1`): `landmark=<id>` (isolate + faceLandmark), `daylight=1` (nền trời ban ngày, tắt bloom, `uSelfLight` 0.95, không fog), `view=photo&az=&el=&dist=&ty=` (camera tự do quanh vật thể, độ / mét, giống harness §4.6 của plan 16).
Ngoài ra thêm `data-testid` cho mọi phần tử DOM tương tác: `start-button`, `music-button`, `progress-chip`, `toast`, `card-overlay`, `card-close`, `card-prev`, `card-next`, `card-title`, `card-message`, `card-image`, `tear-hint`, `tear-cancel`, `reveal-panel`, `reveal-title`, `reveal-close`, `fallback`.

## Unit tests (Vitest, `tests/unit/`)

Môi trường `jsdom` cho DOM, `node` cho logic thuần.

- `content.spec.ts`: `validateContent` với content thật → `[]`; từng lỗi (thiếu id, trùng id, 9 thiệp, 4 quà, kind trùng, ảnh rỗng, tearSequence ≠ 3).
- `rng.spec.ts`: cùng seed → cùng chuỗi; shuffle là hoán vị; seed khác → khác.
- `store.spec.ts`: load mới, persist, markCardViewed idempotent, unlockTop khi đủ 9, markBoxOpened, giftMap tái sinh khi content đổi, localStorage rác, localStorage throw → in-memory.
- `swipe.spec.ts`: `classifySwipe` 4 hướng, quá ngắn, quá chậm, chéo 45° → null, lệch 30° → vẫn nhận.
- `card-layout.spec.ts`: sinh vị trí 9 thiệp với seed cố định → khoảng cách tối thiểu ≥ 0.45, y trong khoảng, không trùng id.
- `tear-flow.spec.ts`: state machine thuần (tách logic khỏi Three): đúng hướng tăng bước, sai hướng không tăng, 3 đúng → `opening`, cancel → `idle`, không cho begin khi đã opened.
- `strings.spec.ts`: không chuỗi rỗng, hàm số nhiều "Còn N thiệp" đúng.
- `synth-sfx.spec.ts`: với `OfflineAudioContext` mock, mỗi SFX trả `AudioBuffer` độ dài > 0 (nếu khó mock → test hàm envelope thuần và đánh dấu).

Mục tiêu coverage logic thuần ≥ 80% (`vitest --coverage`, không tính file Three/render).

## E2E (Playwright, `tests/e2e/`)

### Cấu hình `playwright.config.ts`

- `webServer`: `npm run preview` (chạy trên **bản build**, base `/`), port 4173.
- Projects:
  1. `mobile-chromium`: `devices['iPhone 14 Pro Max']` nhưng `browserName: 'chromium'` (Playwright hỗ trợ emulation viewport/touch/DPR), args `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. **Đây là project bắt buộc xanh trên CI.**
  2. `mobile-webkit`: `devices['iPhone 14 Pro Max']` (WebKit thật). Chạy local và CI nhưng `retries: 2`, và nếu WebGL không khởi tạo được trong headless WebKit thì test `skip` có log rõ (kiểm `__xmas.ready` trong 15 s). Không được xoá project này.
- `baseURL: http://localhost:4173/?debug=1`; mọi test `goto('/?debug=1&reset=1')` rồi `skipStart()` và `setAnimationSpeed(8)` trừ test start-screen.
- `expect` timeout 10 s; `trace: 'retain-on-failure'`, `video: 'retain-on-failure'`, screenshot on failure.

### Helpers (`tests/e2e/helpers.ts`)

- `boot(page, { skipStart = true })`.
- `tapAt(page, x, y)`: `page.touchscreen.tap` (Chromium) hoặc fallback dispatch PointerEvent qua `page.evaluate`.
- `doubleTapAt(page, x, y)`: 2 tap cách 120 ms.
- `swipe(page, dir)`: ưu tiên touch thật bằng CDP `Input.dispatchTouchEvent` (Chromium) với 6 điểm trung gian trong 200 ms; WebKit → `__xmas.swipe(dir)`.
- `drag(page, dx)`: tương tự để test xoay.
- `tapObject(page, name)`: `__xmas.faceObject(name)` → `screenPositionOf` → `tapAt`.

### Test cases

1. `start.spec.ts`: màn start hiện, nút enable sau load, tap → start ẩn, canvas visible, `__xmas.ready`.
2. `scene.spec.ts`: sau boot, `perf().drawCalls ≤ 60` (swiftshader rộng hơn), screenshot baseline scene (`toHaveScreenshot` với `maxDiffPixelRatio: 0.05`, chỉ chạy ở chromium).
3. `rotate-zoom.spec.ts`: drag ngang → yaw thay đổi (đọc qua `__xmas`); pinch khó giả lập → test qua `rig.zoomBy` bằng debug + kiểm clamp.
4. `cards.spec.ts`:
   - tap thật vào `card:1` → overlay mở, title/message đúng content, layout class đúng.
   - next/prev vòng tròn và bỏ qua 10.
   - đóng → overlay ẩn, state có 1.
   - mở 1..9 qua `openCard` → progress "9/9" → toast chứa "Ngôi sao", `state().topUnlocked`.
   - tap star trước khi đủ (test riêng với reset) → toast "Còn 9 thiệp".
   - mở thiệp 10 → overlay đặc biệt có nút "Yêu em".
   - reload → state giữ, star vẫn unlocked (`__xmas.state()`).
5. `gifts.spec.ts`:
   - `setGiftMap` cố định (box1→jumpscare … box5→chicken-feet).
   - doubletap thật vào `box:box2` → `tear-hint` hiện với text đúng hướng đầu.
   - swipe sai → hint vẫn bước 1, toast; swipe đúng ×3 → `reveal-panel` với title đúng kind.
   - đóng → state `openedBoxes` có box2; reload → doubletap box2 không hiện tear-hint, tap đơn hiện reveal lại.
   - lặp cho 5 hộp (parametrized) để chạy cả 5 reveal không lỗi console (bắt `page.on('pageerror')` và `console.error` → fail).
   - cancel giữa chừng → không ghi state.
6. `audio.spec.ts`: music-button toggle đổi `aria-pressed` và `state().muted`, giữ sau reload. (Không kiểm âm thanh thật.)
7. `fallback.spec.ts`: chromium với `--disable-webgl --disable-webgl2` → `fallback` hiển thị và chứa 10 lời chúc.
8. `console.spec.ts`: toàn bộ luồng hạnh phúc (mở 10 thiệp, 5 quà) không có `console.error`/`pageerror`.

### CI

Job `test` trong workflow (plan 12): `npm ci` → `npm run check` → `npx playwright install --with-deps chromium webkit` → `npm run build` → `npm run e2e`. Upload `playwright-report` làm artifact khi fail. Deploy chỉ chạy khi `test` xanh.

## Acceptance criteria

- [ ] `npm run test` xanh, coverage logic ≥ 80%.
- [ ] `npm run e2e` xanh ở project `mobile-chromium` local và CI; `mobile-webkit` xanh hoặc skip có lý do in ra.
- [ ] Debug API không xuất hiện khi mở production không có `?debug=1`.
- [ ] Mọi test không dùng `waitForTimeout` cố định > 500 ms; chờ bằng `expect.poll` / locator.

## Ghi chú implement (Opus, 2026-12-22, M0–M2)

- Debug API hiện có: `ready, version, perf(), rotateTo(yaw), setAnimationSpeed(mult), screenPositionOf(name), faceObject(name)` + phần bổ sung phục vụ e2e: `camera()` (yaw/pitch/distance/target), `zoomBy(f)`, `pickAt(x,y)`, `gestureMode()`, `swipe(dir)`, `setStarUnlocked(b)`, `flags.reducedMotion`, `three {scene,camera,renderer}`. Milestone sau thêm hàm bằng `extendDebug({...})` trong `src/debug/debug-api.ts`.
- Chưa có start screen (M5) nên `boot()` trong `tests/e2e/helpers.ts` chỉ chờ `ready`; có TODO gọi `skipStart()` + `setAnimationSpeed(8)`.
- `scene.spec.ts` hiện chỉ lưu screenshot `test-results/scene.png` để duyệt bằng mắt, chưa dùng `toHaveScreenshot` (tuyết/đèn động → cần đóng băng thời gian trước khi làm baseline, để M6).
- WebKit headless trên Windows có WebGL và đang chạy xanh; cơ chế skip-có-log vẫn giữ trong `skipIfNoWebGL`.

## Ghi chú implement (Opus, 2026-12-22, M3)

- Debug API thêm (qua `extendDebug` trong `main.ts`): `state()`, `reset()` (reset store + dựng lại vị trí thiệp/ngôi sao), `skipStart()` (no-op tới M5), `openCard(id)` (đợi rảnh; nếu đang mở thiệp khác thì đóng trước; `10` đi qua `tryOpenTop`), `closeOverlay()`, `overlayOpen()`, `starUnlocked()`, `toast(msg)`.
- `tests/e2e/helpers.ts`: `boot()` giờ gọi `skipStart()` + `setAnimationSpeed(8)` (tắt bằng `{ skipStart: false }`), thêm `waitReady()` (sau `page.reload()`), `xmas(page, fn, arg)` (gọi `__xmas` có kiểu `XmasTestApi`), `tapAt`, `tapObject` (faceObject → screenPositionOf phải `visible` → touchscreen tap thật).
- Toast tự ẩn bằng timer thật (không theo GSAP timeScale) để e2e chạy 8× vẫn đọc được.
- `npm run e2e` dọn `test-results/` lúc bắt đầu; ảnh duyệt mắt `cards.png`/`card-overlay.png` chụp bằng `scripts/probe.mjs` sau khi chạy e2e.
- Unit mới: `content.spec`, `store.spec` (jsdom cho `?reset=1`), `card-layout.spec`, `strings.spec`.

## Ghi chú implement (Opus, 2026-12-22, M4)

- Debug API thêm: `setGiftMap(map)` (gọi `store.setGiftMap`, kiểm tra đủ 5 box / mỗi kind 1 lần, rồi dựng lại trạng thái 3D), `beginTear(boxId)` (resolve khi hint bước 1 đã hiện), `showGift(boxId)` (xem lại quà đã mở), `tearSwipe(dir)`, `giftState()` → `{phase, boxId, step}`, `revealOpen()`, `giftsIdle()`. `closeOverlay()` giờ đóng cả reveal (hoặc huỷ nếu đang xé); `overlayOpen()` tính cả quà. `flags.reducedMotion` gán được từ test và jumpscare đọc nó.
- **Touch trên software GL**: mỗi sự kiện CDP chỉ được giao sau 1 frame (vài trăm ms ở swiftshader), nên swipe 6 điểm kéo dài ~4 s (> 600 ms → không phải swipe) và 2 tap cách nhau > 320 ms. `swipe()`/`doubleTapAt()` trong helpers gửi `Input.dispatchTouchEvent` kèm **`timestamp`** cách nhau 33 ms → `PointerEvent.timeStamp` đúng như tay thật. WebKit: `__xmas.swipe(dir)`; double-tap bằng 2 `touchscreen.tap`.
- `tests/e2e/gifts.spec.ts`: double-tap thật + swipe thật (box2), swipe sai, reload không xé lại (double-tap → reveal, tap đơn → reveal), tap đơn hộp chưa mở, huỷ giữa chừng không ghi state, 5 test tham số cho từng reveal (kiểm nội dung riêng: vé lật, 18+ và mesh toy, ảnh tải được, 25 tim, dấu "ĐÃ NHẬN"), mở cả 5 → toast cuối, jumpscare reduced-motion.
- Unit mới: `tear-machine.spec.ts`, `box-layout.spec.ts`; `store.spec` thêm `setGiftMap`; `strings.spec` thêm chuỗi quà.
- `scripts/probe.mjs`: env `VIEWPORT=430x932` và `PROBE_WAIT=ms`.

## Ghi chú QA/perf pass (Opus, 2026-12-22)

- Debug API thêm: `cardVisibility(id)`, `gpuMemory()` (`renderer.info.memory` + số program).
- E2e mới: `card-focus.spec.ts` (thiệp 3D mờ sau panel, backdrop blur, next/close/reset), `memory.spec.ts` (mở/đóng thiệp + quà nhiều vòng → geometry/texture/program/DOM về đúng baseline), `robustness.spec.ts` (xoay dọc↔ngang khi đang ở scene/thiệp/xé, tab ẩn/hiện, spam double-tap/swipe/tap/pager, reload giữa lúc xé, mất context WebGL).
- `scripts/perf-measure.mjs <draw|memory|alloc|load|longtasks>`: đo cho `docs/perf-report.md` (Chromium headless dùng GPU thật `--use-angle=d3d11`).
- `faceObject` giờ chờ thêm 2 frame sau khi bay xong: pose của rig chỉ tới camera ở frame kế tiếp, trên GL phần mềm (vài fps) `screenPositionOf` đọc ngay sẽ lệch → tap trượt (spam test flaky ~1/3 dưới tải, nay 8/8).
- `memory.spec.ts` quay camera một vòng trước khi lấy baseline: three chỉ upload geometry khi vật vào frustum lần đầu, nên số geometry phụ thuộc yaw lúc auto-rotate (WebKit từng lệch +1).
- Unit mới `context-lost.spec.ts` (note + chặn vòng reload).

## Ghi chú implement (Opus, 2026-12-22, plan 16 track A)

- `tests/e2e/landmarks.spec.ts`: thứ tự vòng + hợp đồng builder, hướng nhìn đầu tiên (biển LED sau cây, trên ngôi sao, không chạm nút nhạc), chữ có dấu, kéo thật trái → phải / phải → trái, từng ô ở 0° và ±18°, ẩn nửa gần + ngân sách draw call/tam giác, tier low, không cản thiệp/quà/kéo/pinch, chập chờn, reduced motion, 3 viewport. Ảnh chụp ở `test-results/landmarks/`.
- Chạy song song nhiều worktree: `:4173` có thể đang là preview của worktree khác (Vite còn chặn preview thứ hai của cùng project bằng command-lock). Dùng một config Playwright cục bộ đổi cổng + `--bypass-lock` thay vì giết tiến trình của người khác.

## Ghi chú implement (Opus, 2026-12-22, sửa CI run 51063621393)

- **Chờ boot theo CI**: `READY_TIMEOUT_MS` trong `helpers.ts` là 60 s khi có `CI`, 15 s khi chạy máy. Trên runner, GL phần mềm từng boot quá 15 s (`sign fits 1280×800`, mobile-chromium). Lý do skip/lỗi in ra đúng số giây đã chờ.
- **Không dùng `page.setViewportSize` để làm màn hình cao hơn trên WebKit.** Profile iPhone 14 Pro Max có viewport 430×740. Đổi sang 430×932 trên trang đang chạy thì `innerHeight` lên 932, nhưng `documentElement.clientHeight` và vùng hit-test vẫn là 740. Nút ✕ của panel quà nằm dưới y = 740 nên không bấm được (`<html> intercepts pointer events`, timeout 120 s). Đây là lỗi giả lập của Playwright WebKit, iPhone thật không gặp. Hai test toy/Jungkook ở 430×932 giờ đặt viewport lúc tạo context bằng `test.use({ viewport })`, giống `card-paper.spec.ts`.
- `tearOpen` chờ panel quà tối đa 30 s. Intro "legendary" của Jungkook chạy trước panel, và ở vài fps thì lag smoothing của GSAP kéo dài nó quá 10 s.
- **`skipStart()` chờ 2 frame** sau `toDefault(0)`, cùng lý do với `faceObject`. Trước đây đọc vị trí màn hình ngay sau boot có thể thấy pose intro cũ. Test "first view" của landmarks đã xanh nhầm trên mobile-chromium vì vậy; WebKit đo đúng pose nên đỏ. Assertion được sửa theo §5.5 của plan 16 (tên bên phải ngôi sao), xem plan 16 §17.7.
- WebKit trên Windows (chạy ở máy) hay mất context WebGL rồi tự reload, nên lỗi WebKit cục bộ không đáng tin. Hãy đối chiếu với CI (Linux) trước khi kết luận.
