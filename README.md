# Cây thông Giáng sinh 3D 🎄

Trang web 3D làm riêng làm quà Giáng sinh: một cây thông lấp lánh, 10 tấm thiệp treo trên cây và
5 hộp quà dưới gốc. Mở trên điện thoại (ưu tiên iPhone / Safari), chạm để mở, xoay và zoom cây,
chạm thiệp để đọc lời chúc, chạm đúp hộp quà rồi vuốt 3 lần để xé.

**Link:** https://anhnmthe176111.github.io/christmas-tree/

Vite + TypeScript + Three.js + GSAP + Howler. Không backend, không database: mọi nội dung nằm
trong code.

## Đổi ảnh và lời chúc

Mọi nội dung nằm trong **một file duy nhất: `src/content.ts`** (các chỗ cần thay có ghi
`TODO(owner)`).

1. Thả ảnh vào `public/images/cards/` (ảnh thiệp) hoặc `public/images/gifts/` (ảnh quà). Ảnh
   JPG/PNG/WebP đều được (ảnh HEIC của iPhone cần đổi sang JPG trước).
2. Chạy `npm run assets:optimize` để thu nhỏ về ≤ 1024 px, nén WebP ≤ 200 KB (file gốc
   không phải WebP sẽ bị xoá sau khi chuyển).
3. Sửa `src/content.ts`:
   - `recipientName`: tên người nhận (hiện ở màn mở đầu).
   - `cards`: 7 thiệp (thiệp cuối cùng treo trên ngôi sao), mỗi thiệp có `image` (vd `/images/cards/01.webp`), `title`, `message`
     và `layout` (`'side'` = ảnh dọc bên trái, `'stack'` = ảnh ngang ở trên). Thiệp số 10 nằm
     trên đỉnh cây, chỉ mở được sau khi đọc đủ 9 thiệp.
   - `gifts`: tiêu đề, lời nhắn, ảnh của 5 món quà; `boxes`: màu giấy gói và 3 hướng vuốt để xé.
   - `music`: nhạc nền (xem phần Nhạc bên dưới).
4. Đường dẫn ảnh luôn viết từ gốc `public/` (`/images/...`); code tự thêm tiền tố
   `/christmas-tree/` khi chạy trên GitHub Pages.
5. **Thay ảnh thì đổi tên file** (vd `01-v2.webp`) để iPhone không giữ ảnh cũ trong cache.
6. Commit và push lên nhánh `master`: GitHub Actions tự chạy test rồi deploy (khoảng 5–10 phút).

## Chạy trên máy

Cần Node.js ≥ 20.

```bash
npm install
npm run dev          # http://localhost:5173 (thêm --host sẵn: mở được từ điện thoại cùng Wi-Fi)
npm run check        # typecheck + lint + unit test
npm run build        # build tĩnh ra dist/
npm run preview      # xem bản build ở http://localhost:4173
npm run e2e          # test Playwright (tự build + preview)
```

## Xoá trạng thái (xem lại từ đầu)

Thiệp đã đọc, hộp quà đã mở và trạng thái tắt nhạc được lưu trong `localStorage` của trình duyệt.
Muốn bắt đầu lại từ đầu, mở link kèm **`?reset=1`**, ví dụ
`https://anhnmthe176111.github.io/christmas-tree/?reset=1`.

Đừng gửi cho người nhận link có `?debug=1` (đó là chế độ kiểm thử).

## Nhạc

Nhạc nền mặc định: **"Jingle Bells Calm" – Kevin MacLeod (incompetech.com)**, giấy phép
[Creative Commons: By Attribution 4.0](http://creativecommons.org/licenses/by/4.0/).
Bản trong repo đã cắt khoảng lặng đầu/cuối và tăng âm lượng. Credit hiện ở màn hình mở đầu.

Muốn đổi bài: thay file `public/audio/bgm.mp3`, sửa `music.credit` trong `src/content.ts`, và sửa
`loopStart`/`loopEnd` (giây) cho đoạn muốn lặp, hoặc xoá hai dòng đó để lặp cả bài.
