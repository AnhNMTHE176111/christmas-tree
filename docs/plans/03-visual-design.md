# 03 · Visual design

## Cảm xúc muốn đạt
Đêm Giáng sinh ấm, lấp lánh, lãng mạn. "Như game" (sắc nét, có bloom, chuyển động mượt), không "như web app". Tham khảo: Deco My Tree (cây particle phát sáng, nền núi tuyết, UI rất ít).

## Token màu (`src/ui/styles/tokens.css` và `src/config.ts`)

| Token | Hex | Dùng cho |
|-------|-----|----------|
| `--bg-deep` | #070b1f | nền trên cùng |
| `--bg-mid` | #0b1026 | nền chính, theme-color |
| `--bg-horizon` | #1a2a5a | chân trời |
| `--snow` | #f4f7ff | tuyết, chữ chính |
| `--pine` | #1f7a4d | thân cây particle (base) |
| `--pine-light` | #6fd3a0 | particle sáng |
| `--gold` | #ffd166 | đèn, ngôi sao, viền thiệp |
| `--gold-deep` | #e0a62a | bóng vàng |
| `--red` | #e63946 | nút chính, nơ |
| `--red-deep` | #b4232f | |
| `--cream` | #fff5e1 | mặt thiệp |
| `--ink` | #2b1d14 | chữ trên thiệp |
| `--glass` | rgba(10,14,40,.55) | panel overlay, backdrop-filter blur 14px |

Màu đèn trên cây: xoay vòng `#ffd166`, `#ff6b6b`, `#4ecdc4`, `#ffe8a3` theo tỉ lệ 4:2:1:3.

## Font
- Tiêu đề / lời chúc nổi bật: **Dancing Script 700**.
- Nội dung, nút, toast: **Be Vietnam Pro 400/600**.
- Kích thước trên mobile: body 16px, lời chúc 18px/1.6, tiêu đề thiệp 28px, số thiệp 14px uppercase tracking .12em.

## Component UI (DOM, nằm trong `#ui`)

1. **Music button** (góc phải trên, trong safe-area): tròn 44px, nền glass, icon nốt nhạc; khi tắt có gạch chéo; `aria-pressed`.
2. **Progress chip** (đáy giữa): "Đã mở 3/9 thiệp" · pill glass, font 13px. Khi đủ 9 đổi thành "Chạm vào ngôi sao ✨" nhấp nháy nhẹ.
3. **Toast** (trên progress chip): glass, 14px, tự ẩn sau 2,5 s, tối đa 1 toast một lúc.
4. **Card overlay** (plan 06): panel màu cream, bo 20px, bóng ấm, viền vàng mảnh 1px; số thiệp góc trên trái; nút ✕ 44px góc trên phải; nút mũi tên trái/phải ở đáy (ẩn trên thiệp 10).
5. **Gift overlay** (plan 07): nền tối mờ, hộp 3D render ở giữa; dưới hộp là **hint xé**: mũi tên lớn 64px animate theo hướng + chữ "Vuốt lên"; sau khi xé xong thành **reveal panel**.
6. **Start screen** (plan 10): full màn hình, logo chữ Dancing Script "Giáng sinh của em", nút "Chạm để mở 🎄" dạng pill đỏ, credit nhạc nhỏ ở đáy.
7. **Hint lần đầu** (chỉ hiện 1 lần, lưu state): sau 1,5 s vào scene, hiện icon ngón tay vuốt ngang "Kéo để xoay cây" 3 s.

## Motion rules
- Easing mặc định `power2.out`; vào màn `power3.out`; ra màn `power2.in`.
- Thời lượng: micro 150–250 ms, panel 350–450 ms, camera fly 900–1200 ms.
- Mọi overlay vào bằng scale .96→1 + fade; ra ngược lại.
- Tôn trọng `prefers-reduced-motion`: tắt tự xoay, giảm particle tuyết, rút ngắn camera fly còn 300 ms.

## Icon
Dùng SVG inline (nốt nhạc, ✕, mũi tên, ngón tay). Không icon font.

## Acceptance criteria
- [ ] Tất cả màu/font lấy từ token, không hardcode hex trong component.
- [ ] Vùng chạm mọi nút ≥ 44×44 px.
- [ ] UI nằm trong safe-area trên iPhone có Dynamic Island.
- [ ] Chụp màn hình scene chính nhìn "ấm, lấp lánh", không có viền trắng/khoảng trống.
