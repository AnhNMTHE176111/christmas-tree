# 12 · Deploy: GitHub Pages

## Mục tiêu
Push lên `main` → CI test → build với base đúng → deploy GitHub Pages. Repo public.

## Việc cần làm
1. Repo GitHub public (chủ dự án tạo, tên gợi ý `christmas-tree`). Settings → Pages → Source: **GitHub Actions**.
2. `.github/workflows/deploy.yml`:
   ```yaml
   name: ci-deploy
   on:
     push: { branches: [main] }
     workflow_dispatch:
   permissions: { contents: read, pages: write, id-token: write }
   concurrency: { group: pages, cancel-in-progress: true }
   jobs:
     test:
       runs-on: ubuntu-latest
       steps:
         - uses: actions/checkout@v4
         - uses: actions/setup-node@v4
           with: { node-version: 20, cache: npm }
         - run: npm ci
         - run: npm run check
         - run: npx playwright install --with-deps chromium webkit
         - run: npm run build
         - run: npm run e2e
         - if: failure()
           uses: actions/upload-artifact@v4
           with: { name: playwright-report, path: playwright-report }
     build-deploy:
       needs: test
       runs-on: ubuntu-latest
       environment: { name: github-pages, url: ${{ steps.deployment.outputs.page_url }} }
       steps:
         - uses: actions/checkout@v4
         - uses: actions/setup-node@v4
           with: { node-version: 20, cache: npm }
         - run: npm ci
         - run: npm run build
           env: { GH_PAGES_BASE: "/${{ github.event.repository.name }}/" }
         - uses: actions/configure-pages@v5
         - uses: actions/upload-pages-artifact@v3
           with: { path: dist }
         - id: deployment
           uses: actions/deploy-pages@v4
   ```
3. `vite.config.ts` đọc `GH_PAGES_BASE`. Mọi đường dẫn asset trong code dùng `import.meta.env.BASE_URL + 'images/...'` (helper `assetUrl(path)` trong `src/config.ts`), **không** hardcode `/images`.
4. Thêm `public/.nojekyll`, `public/404.html` (copy index để refresh không 404, hoặc chỉ cần vì SPA 1 trang).
5. Cache: Vite hash tên file nên không cần header đặc biệt. Ảnh trong `public/` không hash → khi thay ảnh, **đổi tên file** (vd `01-v2.webp`) hoặc thêm query `?v=` trong content để tránh cache cũ trên iPhone. Ghi rõ trong README.
6. README.md ngắn (tiếng Việt): cách đổi ảnh/lời chúc (`src/content.ts`), chạy `npm run assets:optimize`, push là deploy; cách reset state (`?reset=1`).

## Acceptance criteria
- [ ] Push `main` → workflow xanh → URL `https://<user>.github.io/<repo>/` mở được trên iPhone.
- [ ] Không request 404 trong Network (ảnh, audio, font).
- [ ] Nếu test fail thì không deploy.
- [ ] `workflow_dispatch` chạy được bằng tay.

## Ghi chú implement (Opus, 2026-12-22)
- Repo `AnhNMTHE176111/christmas-tree`, public, nhánh mặc định **`master`** (không phải `main`) → workflow trigger `push: master` + `workflow_dispatch`. Pages đã bật với build type "workflow".
- `GH_PAGES_BASE: /christmas-tree/` cố định trong job deploy. Node 24 trong CI (Vite 8 cần Node ≥ 20.19; Node 20 đã deprecated trên runner).
- Job `test` không chạy `npm run build` riêng: `npm run e2e` tự build + preview (webServer). Upload `playwright-report` + `test-results` khi fail.
- Không thêm `public/404.html` (SPA 1 trang, không có route con); có `public/.nojekyll`.
- Kiểm local: `MSYS_NO_PATHCONV=1 GH_PAGES_BASE=/christmas-tree/ npm run build` (Git Bash trên Windows tự đổi `/christmas-tree/` thành `C:/Program Files/Git/christmas-tree/` nếu thiếu `MSYS_NO_PATHCONV`), `npx vite preview --base /christmas-tree/` → mọi ảnh/audio 200, không 404 (font từ Google Fonts).
- Lưu ý Windows: Playwright đôi khi không tắt được `vite preview` ở :4173 sau khi chạy xong; lần sau `reuseExistingServer` sẽ dùng lại server cũ (dist cũ). Kill tiến trình preview trước khi chạy lại `npm run e2e` nếu thấy kết quả lạ.

- 2026-12-22 (Opus): suite e2e vượt 45 phút sau plan 16 (job bị huỷ do timeout). Tách CI thành job `check` + job `e2e` dạng matrix 2 trình duyệt × 2 shard chạy song song; `build-deploy` cần cả hai. Trên CI mỗi test được 120 s (máy CI render WebGL bằng phần mềm, chậm hơn máy dev).
