# 01 · Project setup

## Mục tiêu
Repo chạy được `npm run dev`, build tĩnh ra `dist/`, có lint/typecheck/test script, cấu trúc thư mục đúng CLAUDE.md.

## Việc cần làm

1. `npm create vite@latest . -- --template vanilla-ts` (hoặc tạo tay tương đương). Node ≥ 20.
2. Cài dependency:
   - runtime: `three`, `gsap`, `howler`
   - dev: `@types/three`, `@types/howler`, `typescript`, `vite`, `vitest`, `@playwright/test`, `eslint`, `@typescript-eslint/*`, `prettier`, `sharp` (script tối ưu ảnh)
3. `tsconfig.json`: `strict: true`, `noUncheckedIndexedAccess: true`, `target: ES2020`, path alias `@/* → src/*`.
4. `vite.config.ts`:
   - `base: process.env.GH_PAGES_BASE ?? '/'` (CI set thành `/<repo-name>/`).
   - `build.target: 'es2020'`, `build.sourcemap: false`, `assetsInlineLimit: 0` (ảnh không inline).
   - Alias `@`.
5. Scripts trong `package.json`:
   ```json
   {
     "dev": "vite --host",
     "build": "vite build",
     "preview": "vite preview --host --port 4173",
     "typecheck": "tsc --noEmit",
     "lint": "eslint src tests --ext .ts",
     "test": "vitest run",
     "test:watch": "vitest",
     "e2e": "playwright test",
     "e2e:ui": "playwright test --ui",
     "check": "npm run typecheck && npm run lint && npm run test",
     "assets:optimize": "node scripts/optimize-images.mjs"
   }
   ```
6. Cấu trúc:
   ```
   src/
     main.ts            bootstrap
     config.ts          hằng số
     content.ts         nội dung (plan 02)
     types.ts           kiểu dùng chung
     scene/             (plan 04) app-scene.ts, tree.ts, lights.ts, star.ts, snow.ts, ground.ts, postfx.ts
     interaction/       (plan 05) camera-rig.ts, gestures.ts, picker.ts
     cards/             (plan 06) cards-3d.ts, card-overlay.ts, card-progress.ts
     gifts/             (plan 07) gift-boxes.ts, tear-flow.ts, reveals/*.ts
     audio/             (plan 08) audio.ts
     state/             (plan 09) store.ts, storage.ts
     ui/                (plan 03/10) strings.ts, toast.ts, start-screen.ts, music-button.ts, styles/*.css
     debug/             (plan 11) debug-api.ts
   public/
     images/cards/  images/gifts/  audio/
   scripts/optimize-images.mjs
   tests/unit/  tests/e2e/
   .github/workflows/deploy.yml
   ```
7. `index.html`:
   - `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">`
   - `<meta name="theme-color" content="#0b1026">`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style: black-translucent`.
   - `<html lang="vi">`, `<title>Giáng sinh của em 🎄</title>` (text trong strings.ts chỉ dùng cho DOM động).
   - Preconnect Google Fonts, load font `Be Vietnam Pro` (400/600) + `Dancing Script` (700) với `display=swap`.
   - Container: `<canvas id="scene">`, `<div id="ui">` (overlay layer), `<div id="start">`.
8. CSS gốc: `height: 100dvh`, `overscroll-behavior: none`, `touch-action: none` trên canvas, `-webkit-tap-highlight-color: transparent`, `user-select: none`, safe-area padding với `env(safe-area-inset-*)`.
9. `.gitignore`: node_modules, dist, playwright-report, test-results, .DS_Store.
10. `.editorconfig`, `.prettierrc` (singleQuote, semi, printWidth 100).

## Acceptance criteria
- [ ] `npm run dev` mở được trang với canvas full màn hình, nền `#0b1026`.
- [ ] `npm run build` ra `dist/` không warning về chunk > 1 MB (nếu có, tách `three` thành chunk riêng qua `manualChunks`).
- [ ] `npm run check` xanh trên repo rỗng.
- [ ] Trên iPhone Safari: không bounce scroll, không zoom bằng double-tap trình duyệt, không highlight xanh khi chạm.

## Rủi ro & dự phòng
- `touch-action: none` + `user-scalable=no`: Safari vẫn có thể pinch-zoom trang ở một số version → thêm listener `gesturestart` `preventDefault` trên `document`.
- Google Fonts chậm → font-display swap đã đủ; không block render.

## Ghi chú implement (Opus, 2026-12-22, M0)
- **TypeScript ghim `~6.0.3`** thay vì bản mới nhất 7.x: `typescript-eslint` 8.x chỉ hỗ trợ TS `<6.1`. Khi typescript-eslint hỗ trợ TS 7 thì nâng.
- ESLint 10 dùng flat config (`eslint.config.js`); script `lint` giữ nguyên như plan (`--ext .ts` vẫn chạy được). Trong `tests/**` cho phép `console.log` (log perf / lý do skip).
- `vite.config.ts`: `manualChunks` tách `three` và `vendor` (gsap+howler); `chunkSizeWarningLimit: 1024` vì riêng three đã ~600 kB (plan chỉ yêu cầu không chunk nào > 1 MB). Vitest cấu hình chung trong `vite.config.ts` (`tests/unit/**/*.spec.ts`, env `node`).
- `playwright.config.ts` → `webServer.command = npm run build && npm run preview` để `npm run e2e` tự build bản mới khi chạy local (tránh test trên `dist/` cũ). CI vẫn build trước như plan 11, build lại chỉ tốn vài giây.
- Thêm `scripts/probe.mjs` (dev tool, không nằm trong scripts của package.json): mở scene trong Chromium headless với viewport iPhone, eval JS tuỳ ý rồi chụp màn hình. Cần `vite preview` đang chạy ở port 4173. Ví dụ: `node scripts/probe.mjs test-results/x.png "__xmas.zoomBy(1.5)" "&tier=high"`; `DESKTOP=1` để chụp 1280×800.
- `.github/workflows/deploy.yml` chưa tạo (plan 12, làm sau khi chủ dự án yêu cầu).
