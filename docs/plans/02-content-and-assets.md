# 02 · Content & assets

## Mục tiêu
Một file `src/content.ts` là **nguồn duy nhất** của 10 thiệp, 5 quà, nhạc. Có placeholder đủ để chạy ngay. Có script tối ưu ảnh.

## Schema (`src/types.ts`)

```ts
export type CardLayout = 'side' | 'stack';

export interface CardContent {
  id: number;                 // 1..10, duy nhất
  image: string;              // '/images/cards/01.webp' (đường dẫn trong public, KHÔNG có base)
  imageAlt?: string;
  title?: string;             // tuỳ chọn, 1 dòng, ví dụ "Lần đầu gặp"
  message: string;            // 2–3 câu, có thể chứa "\n" để xuống dòng
  layout: CardLayout;
  accent?: string;            // màu nhấn riêng (hex) cho mặt sau thiệp, mặc định theo design
}

export type SwipeDir = 'up' | 'down' | 'left' | 'right';

export type GiftKind = 'jumpscare' | 'bts-tickets' | 'toy' | 'jungkook' | 'chicken-feet';

export interface GiftContent {
  kind: GiftKind;
  title: string;              // tiêu đề hiện khi reveal
  caption: string;            // 1–2 câu
  image?: string;             // dùng cho reveal dạng ảnh
  extra?: Record<string, string>; // dữ liệu riêng từng kind (vd ticket fields)
}

export interface BoxContent {
  id: string;                 // 'box1'..'box5'
  wrapColor: string;          // màu giấy gói
  ribbonColor: string;
  tearSequence: [SwipeDir, SwipeDir, SwipeDir]; // 3 hướng xé theo thứ tự
}

export interface MusicContent {
  src: string;                // '/audio/bgm.mp3'
  volume: number;             // 0..1
  loopStart?: number;         // giây, nếu muốn loop từ điệp khúc
  loopEnd?: number;
  credit: string;             // ghi nguồn nhạc
}

export interface Content {
  recipientName: string;      // 'Em' – dùng trong vài câu UI
  cards: CardContent[];       // đúng 10 phần tử, id 1..10, id 10 là thiệp đỉnh cây
  boxes: BoxContent[];        // đúng 5
  gifts: GiftContent[];       // đúng 5, mỗi kind xuất hiện 1 lần; map vào box lúc runtime (plan 09)
  music: MusicContent;
}
```

Thêm hàm `validateContent(c: Content): string[]` trả về danh sách lỗi (số lượng, id trùng, kind trùng, đường dẫn rỗng). Gọi khi khởi động ở dev; có unit test.

## Placeholder ảnh (TODO(owner) thay sau)

- Dùng **Lorem Picsum** (free, không cần key): `https://picsum.photos/seed/xmas-card-01/900/1200` cho thiệp dọc, `/1200/900` cho ngang. Tải về bằng script `scripts/fetch-placeholders.mjs` rồi chạy `assets:optimize` để ra WebP trong `public/images/cards/01.webp … 10.webp`. **Commit file đã tối ưu**, không fetch lúc runtime.
- Thiệp layout `side` dùng ảnh dọc 3:4; layout `stack` dùng ảnh ngang 4:3.
- Quà: `public/images/gifts/jumpscare.webp` (có thể tự vẽ bằng canvas: nền đen + hai mắt đỏ + răng, không cần ảnh thật, tránh ảnh gây sốc quá mức), `jumpscare-after.webp` (ảnh dễ thương, picsum seed `kitten`), `jungkook.webp` (picsum placeholder, TODO(owner)), `chicken-feet.webp` (picsum placeholder, TODO(owner)).
- Script `optimize-images.mjs` (sharp): resize cạnh dài ≤ 1024, WebP quality 80, ghi đè vào `public/images/**`. Có log kích thước trước/sau.

## Placeholder lời chúc (AI tạo tạm, TODO(owner) thay)

| id | layout | title | message |
|----|--------|-------|---------|
| 1 | side | Thiệp số 1 | Giáng sinh năm nay anh không mua được tuyết, nên anh làm cho em cả một cây thông. Mỗi tấm thiệp trên cây là một điều anh muốn nói với em. |
| 2 | stack | Thiệp số 2 | Em biết không, điều anh thích nhất ở mùa đông là có lý do để nắm tay em lâu hơn. Mùa này lạnh thật đấy, nhưng ở cạnh em thì không. |
| 3 | side | Thiệp số 3 | Cảm ơn em vì những ngày bình thường nhất cũng trở nên đáng nhớ. Anh không cần phép màu Giáng sinh, anh có em rồi. |
| 4 | stack | Thiệp số 4 | Có những chuyện anh chưa kịp nói, có những lời anh chưa kịp cảm ơn. Thiệp này anh để dành cho tất cả những điều đó. |
| 5 | side | Thiệp số 5 | Nếu ông già Noel hỏi anh muốn gì, anh sẽ xin thêm thật nhiều mùa Giáng sinh giống thế này. Có em, có nhạc, có đèn nhấp nháy. |
| 6 | stack | Thiệp số 6 | Anh thích cách em cười khi thấy đèn Giáng sinh. Anh làm cây thông này chỉ để được thấy nụ cười đó thêm một lần nữa. |
| 7 | side | Thiệp số 7 | Mỗi năm anh lại có thêm một lý do để biết ơn. Năm nay lý do lớn nhất là em. |
| 8 | stack | Thiệp số 8 | Đừng lo nếu em chưa tìm thấy hết thiệp. Cũng như anh, chúng luôn ở đâu đó quanh em thôi. |
| 9 | side | Thiệp số 9 | Em đã mở gần hết rồi đấy. Còn một tấm nữa ở trên đỉnh cây, nhưng nó chỉ sáng lên khi em đã đọc đủ chín tấm này. Giống như anh, chỉ sáng lên khi có em. |
| 10 | stack | Thiệp cuối cùng | Chúc em một Giáng sinh thật ấm, thật vui, và thật nhiều điều để mong chờ. Cảm ơn em vì đã ở đây, năm nay và những năm sau nữa. Merry Christmas, em yêu. |

## Placeholder nội dung 5 quà

| kind | title | caption | ghi chú thể hiện (chi tiết ở plan 07) |
|------|-------|---------|----------------------------------------|
| jumpscare | BÙM! | Đùa thôi mà, đừng giận nha 😝 | 1,5 s hình dọa + SFX hét vừa phải, sau đó ảnh dễ thương |
| bts-tickets | Vé concert BTS | Hai vé, một cho em và một cho người ngồi cạnh em. Ngày giờ: khi nào BTS tour thì mình đi. | Thẻ "vé" tự thiết kế dạng voucher lời hứa, **không** bắt chước thương hiệu/vé thật |
| toy | Một món quà... 18+ | Dùng cho những đêm anh đi công tác. Hoặc không. Tuỳ em. | Vật 3D dựng bằng geometry (capsule + 2 sphere), màu hồng pastel, lắc lư |
| jungkook | Jungkook phiên bản giấy | Anh không mời được bản thật, nên đây là bản anh in được. Tim vẫn thật nhé. | Ảnh đứng, tim bay, TODO(owner) thay ảnh |
| chicken-feet | Một hộp chân gà sả tắc | Phiếu đổi 1 hộp chân gà sả tắc, giao tận tay, không giới hạn thời hạn. | Ảnh + thẻ phiếu đổi |

## Hộp quà (5 hộp, hướng xé cố định theo hộp)

| id | wrapColor | ribbonColor | tearSequence |
|----|-----------|-------------|--------------|
| box1 | #c62828 (đỏ) | #ffd54f | up, right, down |
| box2 | #1b5e20 (xanh) | #ffebee | left, up, right |
| box3 | #f9f1dc (kem) | #c62828 | down, left, up |
| box4 | #1565c0 (xanh dương) | #ffffff | right, down, left |
| box5 | #ffd54f (vàng) | #c62828 | up, left, down |

## Nhạc

- Ưu tiên nhạc Creative Commons / public domain có link tải trực tiếp. Gợi ý: Kevin MacLeod (incompetech.com, CC BY 4.0) các bài "Jingle Bells", "Deck the Halls B", "We Wish You a Merry Christmas". Ghi credit vào `music.credit` và hiển thị nhỏ ở màn start.
- Cắt/loop: nếu không có công cụ cắt, dùng `loopStart/loopEnd` trong Howler sprite để lặp đoạn hay nhất.
- Nếu không tải được: **fallback** tạo giai điệu "Jingle Bells" bằng Web Audio oscillator (chuông, 8 ô nhịp, loop). Ghi rõ TODO(owner) thả `public/audio/bgm.mp3`.
- Giới hạn file ≤ 2 MB (mp3 128 kbps, ≤ 2 phút).

## SFX (tự tổng hợp bằng Web Audio nếu không có file, xem plan 08)
`tap-bell`, `card-open`, `paper-tear` (3 biến thể pitch), `gift-pop`, `star-shine`, `jumpscare`, `wrong-swipe`.

## Acceptance criteria
- [ ] `validateContent(content)` trả về `[]` và có unit test cho từng loại lỗi.
- [ ] 10 ảnh thiệp + 4 ảnh quà đã tối ưu trong `public/images`, mỗi file ≤ 200 KB.
- [ ] `public/audio/bgm.mp3` ≤ 2 MB hoặc fallback synth hoạt động, credit hiển thị.
- [ ] Mọi placeholder có comment `// TODO(owner)`.

## Ghi chú implement (Opus, 2026-12-22, M3)
- `src/types.ts` + `src/content.ts` đúng schema; mọi placeholder có `// TODO(owner)`. Đường dẫn ảnh viết dạng `'/images/cards/01.webp'` nhưng **luôn** đi qua `assetUrl(path)` (`src/config.ts`, dựa trên `import.meta.env.BASE_URL`) — plan 12 không cần sửa gì thêm.
- `content.ts` export thêm `CARD_COUNT`, `TOP_CARD_ID`, `BOX_COUNT`, `GIFT_KINDS`, `cardById()`. Ảnh "after" của jumpscare nằm ở `gifts[jumpscare].extra.after`.
- `validateContent()` kiểm thêm: layout hợp lệ, hướng xé hợp lệ, màu hộp rỗng, `music.volume ∈ [0,1]`. Gọi lúc boot ở dev (`console.warn` nếu có lỗi).
- `scripts/fetch-placeholders.mjs`: tải 10 ảnh thiệp (seed `xmas-card-01..10`, 900×1200 cho `side`, 1200×900 cho `stack`) + `jumpscare-after` (seed `kitten`), `jungkook`, `chicken-feet` từ Lorem Picsum; mất mạng thì tự sinh ảnh gradient bằng sharp. `jumpscare` luôn tự vẽ (SVG → sharp: nền đen, 2 mắt đỏ, răng). Bỏ qua file đã có, `--force` để tải lại.
- `optimize-images.mjs`: giữ nguyên WebP đã đạt (≤ 1024 px, ≤ 200 KB) để tránh nén chồng; nếu > 200 KB thì hạ quality từng bước 6 (tối thiểu 50). Hiện mọi file ≤ 200 KB (lớn nhất 191 KB).
- Nhạc: `music.src = '/audio/bgm.mp3'` + credit tạm, chưa có file — để M5 (plan 08) xử lý.
