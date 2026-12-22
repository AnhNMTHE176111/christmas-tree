# 15 · Thiệp: bỏ tiêu đề trùng, giấy kẻ dòng viết tay, charm trang trí

> Phản hồi của chủ dự án (2026-12-22) sau khi xem bản local.

## 1. Bỏ tiêu đề trùng
- Header nhỏ "THIỆP SỐ N" giữ nguyên. Tiêu đề lớn (`card.title`) chỉ hiện khi có và **khác** nhãn số (so sánh không phân biệt hoa thường, bỏ khoảng trắng). Nếu trùng hoặc rỗng thì ẩn.
- Unit test cho hàm `shouldShowTitle(card)`.

## 2. Giấy kẻ dòng, chữ viết tay
- Vùng lời chúc trông như giấy viết thư: các dòng kẻ ngang **chấm** (dotted, màu nâu nhạt alpha ~.35) cách đều, chữ nằm đúng trên dòng (baseline khớp dòng kẻ, căn bằng `line-height` = khoảng cách dòng, `background-position` tính theo đó). Kẻ thêm 1–2 dòng trống cuối như giấy thật.
- Font viết tay **có hỗ trợ tiếng Việt đầy đủ dấu**, self-host qua `@fontsource/*` (không thêm `<link>` Google Fonts). Ứng viên theo thứ tự: Patrick Hand, Pangolin, Mali, Sriracha, Itim. Chọn font nhìn "viết tay bút bi" đẹp nhất mà dấu tiếng Việt hiển thị đúng (kiểm bằng ảnh chụp với các chữ "Nguyệt, thương, cõng, những, ấy").
- Màu mực xanh đậm hoặc nâu mực; cỡ chữ đủ đọc trên iPhone (≥ 19px).
- Tiêu đề lớn có thể giữ Dancing Script.
- Font được preload ở màn loading (thêm vào danh sách font của `src/loader.ts`), tránh nhảy font khi mở thiệp.

## 3. Charm trang trí trên mỗi thiệp
- Mỗi thiệp có 2–3 charm nhỏ kiểu móc khoá / sticker: vòng kim loại vàng + dây xích ngắn + mặt charm, treo ở mép panel hoặc dán ở góc ảnh, xoay nhẹ, đung đưa chậm bằng CSS (tắt khi `prefers-reduced-motion`).
- Bộ charm (SVG inline tự vẽ, hoặc emoji Apple cho iPhone nếu nhìn đẹp hơn; SVG ưu tiên để đồng nhất trên mọi máy): gấu bông, cây thông nhỏ, logo BTS (hai hình thang dạng cánh cửa, vẽ đơn giản), trái tim tím "borahae", micro, bông tuyết, kẹo gậy, chuông, ngôi sao, bánh gừng, găng tay len. Không vẽ nhân vật có bản quyền (BT21…).
- Cấu hình charm theo thiệp ở `src/cards/card-charms.ts` (map id → danh sách charm + vị trí), có mặc định xoay vòng để thiệp nào cũng có. Chủ dự án sửa file này nếu muốn đổi.
- Charm không che chữ và không che mặt người trong ảnh (đặt ở góc/mép), không chặn nút ✕ ‹ ›.
- Thiệp cuối (đỉnh cây) có bộ charm riêng nổi bật hơn.

## Acceptance criteria
- [ ] Không còn tiêu đề trùng ở mọi thiệp.
- [ ] Lời chúc nằm trên dòng kẻ chấm, chữ viết tay đọc rõ, dấu tiếng Việt đúng.
- [ ] Mỗi thiệp có charm đẹp, không che nội dung, đung đưa nhẹ.
- [ ] Layout `side` và `stack` đều đẹp ở 430×932 và 375×667; nội dung dài vẫn cuộn được và dòng kẻ cuộn theo chữ.
- [ ] e2e thiệp hiện có vẫn xanh.

## Ghi chú implement (Opus, 2026-12-22)
File: `src/cards/{card-title,card-charms,charm-svgs}.ts` (mới), `src/cards/card-overlay.ts`, `src/cards/card-overlay.css` (mới), `src/loader.ts` (thêm font vào preload), `package.json` (`@fontsource/patrick-hand`).
- **CSS thiệp tách khỏi `ui.css`**: toàn bộ phần "Card overlay (plan 06)" chuyển nguyên sang `src/cards/card-overlay.css` (import trong `card-overlay.ts`), rồi sửa ở đó. `ui.css` chỉ còn khối reduced-motion của drag-hint/progress-chip. Màu giấy/mực là token cục bộ trên `.card-overlay` (`--ink-pen`, `--rule-dot`, `--paper-noise`…).
- **Tiêu đề trùng**: `shouldShowTitle(card)` (`card-title.ts`) gập chữ thường, bỏ dấu (cả đ→d), bỏ khoảng trắng/dấu câu; ẩn khi rỗng hoặc bằng "thiệp số N" / "thiệp N" / "số N" / "N". `card-title` vẫn giữ textContent (chỉ `hidden`), nên e2e cũ không đổi.
- **Font viết tay: Patrick Hand** (so ảnh chụp Chromium + WebKit với Pangolin, Mali, Sriracha, Itim, Playpen Sans, Shantell Sans, Charm, Grandstander): giống chữ bút bi viết nắn nót nhất, dấu chồng (ệ, ữ, ẫ, ở, Ừ) đúng, nhẹ nhất (latin 24 KB + vietnamese 12 KB woff2). Pangolin cũng đẹp nhưng 92 KB và trông "font tròn" hơn; Mali/Itim/Playpen giống chữ in. Tự khai báo 2 `@font-face` (latin + vietnamese, có `unicode-range`) trỏ thẳng vào file woff2 của `@fontsource/patrick-hand`, không kéo subset latin-ext. `DEFAULT_FONTS` thêm `400 1em "Patrick Hand"`; vì `document.fonts.load(spec)` chỉ tải subset Latin, overlay gọi thêm `fonts.load(..., 'Nguyệt thương…')` khi khởi tạo để tải luôn subset tiếng Việt trước khi mở thiệp.
- **Giấy kẻ dòng**: dòng kẻ là `radial-gradient` chấm tròn 7 px lặp, ô nền cao đúng `--rule` = `line-height`, vẽ trên chính `<p>` lời chúc nên cuộn theo chữ. Chấm nằm dưới baseline 1.5 px: baseline của Patrick Hand cách giữa line box `0.363 em` (đo bằng Chromium và WebKit). `padding-bottom: 2 × rule` = 2 dòng trống. Cỡ chữ: stack 23/34 px, side 21/31 px (màn < 380 px: 22/32), mực `#22346e`. Nền giấy thêm noise SVG (feTurbulence) rất nhẹ + bóng trong ấm. Không kẻ lề đỏ (thử thấy rối ở cột hẹp của layout side).
- **Sửa lỗi có sẵn**: ở layout `side` (`align-items: start`) lời chúc dài tràn ra ngoài panel, đè lên pager thay vì cuộn (nặng hơn khi chữ to hơn). Thêm `grid-template-rows: minmax(0, 1fr)` cho side và `align-self: stretch` cho `.card-panel__text`; có e2e bắt lỗi này.
- **Charm**: 11 loại SVG inline vẽ tay (gấu bông, cây thông, logo BTS hai cánh cửa trên đĩa tím, tim tím, micro, bông tuyết, kẹo gậy, chuông, ngôi sao, người bánh gừng, găng tay len), mỗi cái có gradient + highlight. Viền lấy bằng SVG filter từ alpha dãn nở: kiểu móc khoá = viền kim loại vàng (enamel charm) + khoen tròn + xích ngắn; kiểu sticker = viền trắng cắt khuôn + bóng mờ. Id gradient/filter có tiền tố riêng cho mỗi lần render (không trùng id giữa các charm).
- **Vị trí** (`card-charms.ts`): `hang-left|mid|right` (41/58/75 % mép trên, trong khoảng trống giữa "THIỆP SỐ N" và ✕, khoen nằm đúng mép thiệp, đung đưa ±7° quanh khoen, chu kỳ/pha theo hash id) và `photo-tl|tr|bl|br` (sticker 52 px ở góc ảnh, nghiêng ra ngoài 7–16°; layout side 44 px và góc phải chỉ lấn 9 px vào khe chữ). `photo-tr` đặt thấp 9 px để không chạm nút ✕ kể cả khi nghiêng. `pointer-events: none`, `aria-hidden`. Reduced motion: tắt đung đưa.
- **Mặc định**: `CARD_CHARMS` (override theo id, đang rỗng) → thiệp đỉnh dùng `TOP_CARD_CHARMS` (5 charm: sao, BTS, tim treo + cây thông, chuông dán — nhiều hơn 2–3 vì là thiệp đặc biệt) → còn lại xoay vòng 7 bộ `DEFAULT_SETS` theo `(id-1) % 7`: 1 gấu+kẹo gậy+bông tuyết, 2 BTS+tim+thông, 3 thông+chuông+bánh gừng, 4 tim+găng+sao, 5 micro+BTS+gấu, 6 găng+bánh gừng+kẹo gậy, 7 bông tuyết+gấu+tim. Chạy đúng cho 7 hay 10 thiệp.
- **Test**: unit `card-title.spec.ts`, `card-charms.spec.ts` (2–3 charm/thiệp, không trùng vị trí/loại, deterministic, id SVG duy nhất, mọi `url(#…)` trỏ tới id có thật). e2e `card-paper.spec.ts` ở 430×932 và 375×667: mọi thiệp + thiệp đỉnh — font Patrick Hand đã tải (cả chữ có dấu), cỡ ≥ 19 px, bước dòng kẻ = line-height, đúng bộ charm, không charm nào đè dòng chữ/tiêu đề (đo từng line box), nút ✕ ‹ › "Yêu em", hay vùng giữa ảnh (50 % × 60 %); lời chúc dài + tiêu đề dài vẫn cuộn trong panel ở cả 2 layout; đung đưa tắt khi reduced motion.
- Ảnh: `docs/screenshots/card-paper-*.png`.
