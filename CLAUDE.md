# Christmas Tree 3D – Món quà Giáng sinh

> Trang web 3D cây thông Noel làm riêng cho một người. Không phải sản phẩm thương mại, không có admin, không có backend.
> Mục tiêu duy nhất: người nhận mở link trên điện thoại và thấy "wow".

## Trạng thái dự án

- **Giai đoạn hiện tại:** Bộ plan đầy đủ nằm trong `docs/plans/`. Bước tiếp theo là **implement theo plan** (xem phân vai bên dưới).
- Thứ tự làm việc đã thống nhất: (1) CLAUDE.md ✅ → (2) làm rõ yêu cầu ✅ → (3) chọn công nghệ ✅ → (4) phác thảo UI/flow ✅ → (5) plan chi tiết từng phần ✅ → (6) implement + test → (7) deploy.

## Phân vai (rule từ chủ dự án, 2026-12-21)

| Vai | Model | Nhiệm vụ |
|-----|-------|----------|
| Kiến trúc / brainstorm | **Fable** | Brainstorm mọi thứ, viết và bảo trì các file plan trong `docs/plans/`. Không implement. |
| Implement + test | **Opus** | Code theo đúng plan, viết unit test và **e2e test** cẩn thận, tự chạy test trước khi báo xong. |

Quy tắc cho Opus khi implement:
1. Đọc `docs/plans/00-master-plan.md` trước, làm theo thứ tự milestone trong đó. Mỗi plan có mục **Acceptance criteria**; chưa đạt thì chưa được đánh dấu xong.
2. Nếu plan thiếu hoặc mâu thuẫn với thực tế, **không tự đổi thiết kế lớn**: ghi vào mục "Ghi chú implement" cuối file plan tương ứng, chọn phương án nhỏ nhất, rồi đi tiếp.
3. Ảnh và lời chúc hiện là **placeholder** (ảnh lấy từ nguồn free trên mạng, lời chúc do AI tạo). Giữ mọi placeholder trong `src/content.ts` với comment `// TODO(owner)`.
4. Mọi tính năng phải có cách kiểm thử không cần tay người: expose debug API `window.__xmas` khi `?debug=1` (xem `docs/plans/11-testing.md`).
5. Commit nhỏ theo milestone, message tiếng Anh, tiền tố `feat:`, `fix:`, `test:`, `chore:`.
- Tài liệu nguồn sự thật: `docs/requirements.md` (nghiệp vụ), `docs/tech-stack.md` (công nghệ), `docs/ux-flow.md` (luồng), `docs/plans/*.md` (plan implement từng phần). Khi có mâu thuẫn, docs thắng phần tóm tắt trong file này.
- Ngôn ngữ trao đổi với chủ dự án: **tiếng Việt**. Code, comment, tên biến: tiếng Anh.

## Yêu cầu gốc (từ chủ dự án)

1. **3D** thật sự (không phải ảnh 2D giả 3D).
2. **Mobile-first**: tối ưu cho điện thoại trước, desktop chỉ cần chạy được.
3. **Tương tác với cây**: xoay tròn (drag/swipe), zoom to / thu nhỏ (pinch).
4. **Thiệp trên cây**: nhiều tấm thiệp treo trên cây, mỗi thiệp = 1 ảnh + 1 lời chúc riêng. Chạm vào thiệp để xem.
5. **Hộp quà 3D dưới gốc cây**: nhấn đúp (double-tap) → hộp quà hiện ra / phóng to → người dùng **vuốt** trên màn hình để "xé/mở" hộp → lộ ra món quà bất kì. Nội dung quà sẽ được cung cấp sau.
6. **Thiết kế đẹp, bắt mắt, chủ đề Giáng sinh, chạy mượt** (60fps trên điện thoại tầm trung là mục tiêu).
7. **Nội dung hard-code**: ảnh, lời chúc, quà đặt trực tiếp trong repo. Muốn đổi thì sửa code và deploy lại. **Không làm trang admin.**
8. **Nhạc nền.**

## Nguyên tắc thiết kế & kỹ thuật (bắt buộc tuân theo)

- **Hiệu năng trên điện thoại là ưu tiên số 1.** Mọi quyết định (số lượng particle, độ phân giải texture, số lượng đèn, post-processing) phải cân với mục tiêu mượt trên iPhone đời 2020+ và Android tầm trung.
- **Ảnh phải được tối ưu trước khi đưa vào repo** (resize về tối đa ~1024px cạnh dài, nén WebP/JPEG). Không commit ảnh gốc từ máy ảnh.
- **Nội dung tách khỏi logic**: thiệp, quà, nhạc khai báo trong một file dữ liệu duy nhất (ví dụ `src/content.ts` / `content.json`), để lần sau chỉ cần sửa file đó.
- **Autoplay audio bị chặn trên mobile** → luôn cần một màn hình mở đầu (tap để bắt đầu) để vừa unlock audio, vừa che thời gian load asset.
- **Có loading screen** có tiến độ; không để màn hình trắng.
- **Fallback**: nếu thiết bị không hỗ trợ WebGL hoặc quá yếu, hiển thị thông báo lịch sự thay vì crash.
- **Không dùng backend, không database, không analytics.** Deploy tĩnh.
- **Không thêm thư viện lớn khi chưa cần**; mỗi dependency phải có lý do.
- Giữ thẩm mỹ **ấm, lãng mạn, Giáng sinh** (xanh thông, đỏ, vàng ánh kim, tuyết trắng, nền đêm xanh đậm). Tránh màu neon, tránh UI "web app công ty".

## Công nghệ (chi tiết: `docs/tech-stack.md`)

Vite + TypeScript · Three.js thuần (không R3F) · GSAP · Howler.js · localStorage · GitHub Pages qua GitHub Actions.
Cây thông = particle/InstancedMesh sinh bằng code. Thiệp mở = overlay HTML. Hộp quà = geometry dựng bằng code, xé 3 mảng giấy bằng tween.

## Cấu trúc thư mục

```
christmas-tree/
├── CLAUDE.md
├── docs/                 ← requirements.md, tech-stack.md, ux-flow.md
├── public/
│   ├── images/cards/     ← ảnh 7 thiệp (đã tối ưu ≤1024px, WebP)
│   ├── images/gifts/     ← ảnh/asset cho 5 món quà
│   └── audio/            ← bgm.mp3 + sfx
├── src/
│   ├── content.ts        ← TOÀN BỘ nội dung hard-code: 7 thiệp, 5 quà, hướng xé, nhạc
│   ├── main.ts           ← bootstrap, loading, tap-to-start
│   ├── scene/            ← tree, lights, snow, cards3d, giftbox, camera, postfx
│   ├── interaction/      ← gestures (drag/pinch/tap/double-tap/swipe), raycast
│   ├── ui/               ← overlay thiệp, overlay quà, toast, nút nhạc
│   ├── audio/            ← wrapper Howler
│   └── state/            ← localStorage (key `xmas-tree:v1`)
└── .github/workflows/deploy.yml
```

## Quyết định đã chốt

| # | Quyết định | Ngày | Ghi chú |
|---|-----------|------|---------|
| 1 | Không có admin/backend, nội dung hard-code | 2026-12-21 | Yêu cầu gốc |
| 2 | Mobile-first, thiết bị đích iPhone 14 Pro Max / Safari | 2026-12-21 | |
| 3 | 7 thiệp đánh số; 1–6 random quanh cây, 7 ở đỉnh, khóa tới khi mở đủ 6 | 2026-12-22 | Thiệp xem lại được. Ban đầu 10 thiệp, chủ dự án giảm còn 7 theo số ảnh thật |
| 4 | 5 hộp quà, gán quà random lần đầu rồi cố định; mở 1 lần duy nhất | 2026-12-21 | Lưu localStorage |
| 5 | Xé hộp = 3 lần vuốt theo hướng được chỉ dẫn | 2026-12-21 | |
| 6 | Không intro nhập tên/mật khẩu; chỉ tap-to-start tối giản | 2026-12-21 | Bắt buộc để unlock audio |
| 7 | UI tiếng Việt, tối thiểu nút; tương tác trực tiếp trên vật thể 3D | 2026-12-21 | |
| 8 | 1 bài nhạc nền loop, không bản quyền, Claude chọn | 2026-12-21 | Chủ dự án có thể tự thay file |
| 9 | Stack: Vite + TS + Three.js thuần + GSAP + Howler | 2026-12-21 | ADR-001 |
| 10 | Deploy GitHub Pages, **repo public**, không cần link riêng tư | 2026-12-21 | Chủ dự án đã chấp nhận ảnh công khai |
| 11 | Fable viết plan, Opus implement + test (unit + e2e) | 2026-12-21 | Rule từ chủ dự án |
| 12 | Dùng ảnh placeholder từ mạng + lời chúc AI tạo tạm, chủ dự án thay sau | 2026-12-21 | |

## Việc cần chủ dự án cung cấp trước/trong khi code

- [x] 7 ảnh thiệp thật (2026-12-22). Lời chúc do Claude viết theo ảnh, chủ dự án có thể sửa trong `src/content.ts`.
- [ ] Chi tiết 5 món quà: ảnh/asset và cách muốn thể hiện (xem `docs/requirements.md` §2).
- [ ] (Tuỳ chọn) File nhạc nền riêng nếu không dùng bài Claude chọn.
- [ ] Rule bổ sung cho giai đoạn implement (chủ dự án nói sẽ gửi).

Khi chưa có ảnh/lời chúc thật, dùng **placeholder** trong `content.ts` và đánh dấu `TODO` rõ ràng.

## Lệnh thường dùng

Mọi lệnh cần Node ≥ 20 (máy chủ dự án: Node 26 ở `C:\Program Files\nodejs`).

| Lệnh | Việc |
|------|------|
| `npm run dev` | Dev server (`--host` để mở trên điện thoại cùng Wi-Fi) |
| `npm run check` | typecheck + lint + unit test (Vitest) |
| `npm run build` / `npm run preview` | Build tĩnh ra `dist/` / xem bản build ở :4173 |
| `npm run e2e` | Playwright (tự build + preview); project `mobile-chromium` bắt buộc xanh |
| `node scripts/fetch-placeholders.mjs` | Tải ảnh placeholder (Lorem Picsum) + vẽ ảnh jumpscare; chạy `assets:optimize` sau đó |
| `npm run assets:optimize` | Resize/nén ảnh trong `public/images` sang WebP ≤ 1024 px, ≤ 200 KB |
| `node scripts/probe.mjs out.png [js] [query]` | Chụp scene headless để duyệt hình (cần preview đang chạy) |

Debug: thêm `?debug=1` để có `window.__xmas`; `?tier=high|mid|low` ép mức hiệu năng.
