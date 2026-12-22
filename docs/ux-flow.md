# Phác thảo luồng trải nghiệm (2026-12-21)

## 0. Loading + Tap-to-start
- Nền tối, tuyết rơi nhẹ bằng CSS, thanh tiến độ mảnh.
- Dòng chữ: "Chạm để mở món quà Giáng sinh 🎄".
- Tap → unlock audio, nhạc fade-in, chuyển sang scene chính (camera bay từ xa vào cây).

## 1. Scene chính
```
┌───────────────────────────┐
│ ♪ (góc phải trên: nhạc)   │
│                           │
│          ★  ← thiệp 10    │
│         /▲\               │
│        / ▲ \  [3]   [7]   │
│       /  ▲  \             │
│   [1]/   ▲   \[5]         │
│     /  [9]▲   \           │
│    /     ▲  [2]\          │
│   ───────────────         │
│   🎁  🎁  🎁  🎁  🎁       │
│                           │
│  "Đã mở 3/9 thiệp"  (nhỏ) │
└───────────────────────────┘
```
- 1 ngón kéo ngang: xoay cây. Kéo dọc: nghiêng nhẹ (giới hạn).
- 2 ngón pinch: zoom (giới hạn min/max).
- Không chạm 4 giây → tự xoay chậm.
- Tap thiệp → §2. Double-tap hộp quà → §3.
- Chỉ báo tiến độ nhỏ ở đáy: "Đã mở 3/9 thiệp".

## 2. Mở thiệp (1–9)
1. Camera bay tới thiệp, thiệp phóng to và lật.
2. Overlay HTML trượt lên: số thứ tự, ảnh, lời chúc (layout `side` hoặc `stack`).
3. Nút ✕ đóng; vuốt trái/phải để sang thiệp kế/trước theo số.
4. Đánh dấu đã xem → thiệp trên cây sáng hơn / có tick nhỏ.
5. Khi đủ 9: ngôi sao đỉnh cây bừng sáng, pulse, rung nhẹ (haptic nếu có), toast: "Ngôi sao đã sáng. Chạm vào ngôi sao".

## 2b. Thiệp 10 (đỉnh cây)
- Chưa đủ 9: tap vào ngôi sao → lắc nhẹ, toast "Còn N thiệp nữa".
- Đủ 9: camera bay lên đỉnh, ngôi sao mở ra như hoa, thiệp 10 hiện ở layout đặc biệt (toàn màn hình, nền ánh vàng), kèm pháo hoa nhẹ phía sau.

## 3. Mở hộp quà
1. Double-tap hộp → camera zoom, nền mờ, hộp lơ lửng giữa màn hình, xoay chậm.
2. Hướng dẫn xé lần 1: mũi tên + "Vuốt lên ↑". Vuốt đúng → mảng giấy 1 bay ra, SFX xé giấy.
3. Lần 2: "Vuốt sang phải →". Lần 3: "Vuốt xuống ↓". (Hướng cố định theo hộp, khai báo trong content.)
4. Vuốt sai hướng → hộp rung, hướng dẫn nhấp nháy.
5. Sau lần 3: nắp bật, ánh sáng vàng tràn ra, pháo giấy; món quà hiện lên (3D object hoặc ảnh/card tùy món).
6. Nút ✕ → về scene chính; hộp hiển thị trạng thái đã mở (nắp lệch, giấy rách). Tap lại hộp đã mở → hiện lại món quà, không xé lại.

## 4. Trạng thái lưu (`localStorage`, key `xmas-tree:v1`)
```json
{
  "openedCards": [1, 3, 7],
  "giftMap": { "box1": "jumpscare", "box2": "bts-tickets", ... },
  "openedBoxes": ["box2"],
  "seed": 123456
}
```

## 5. Âm thanh
- Nhạc nền loop, volume 0.5, nút bật/tắt góc phải.
- SFX: leng keng (tap thiệp), lật giấy (mở thiệp), xé giấy ×3, "ta-da" + pháo giấy (quà), lấp lánh (ngôi sao sáng).
