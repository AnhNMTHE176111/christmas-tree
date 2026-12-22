# 08 · Audio

## Mục tiêu
Nhạc nền loop (đoạn điệp khúc), SFX cho tương tác, unlock được trên iOS Safari ngay tap đầu tiên, nút bật/tắt, không lỗi khi thiếu file.

## Kiến trúc (`src/audio/audio.ts`)
- Dùng **Howler.js** (`html5: false` để dùng Web Audio → loop/sprite chính xác).
- `Audio` singleton:
  - `unlock(): Promise<void>` gọi trong handler tap-to-start (plan 10): `Howler.ctx.resume()` + play BGM volume 0 fade lên 0.5 trong 1,5 s.
  - `playBgm()`, `pauseBgm()`, `toggleMuted()`, `isMuted()`.
  - `sfx(name, { rate?, volume? })`.
  - `duck(ms)`: giảm BGM về 0.2 trong lúc jumpscare rồi trả lại.
- BGM: nếu có `loopStart/loopEnd` trong content → Howler sprite `{ chorus: [start*1000, (end-start)*1000, true] }`.
- SFX: ưu tiên file trong `public/audio/sfx/*.mp3`; **nếu không có file**, dùng bộ tổng hợp Web Audio (`synth-sfx.ts`):
  - `tap-bell`: sine 880 Hz + 1760 Hz decay 0,4 s.
  - `card-open`: noise burst lọc highpass 80 ms + bell nhẹ.
  - `paper-tear`: white noise 220 ms, bandpass quét 1,2→3 kHz, gain envelope răng cưa; pitch theo step.
  - `gift-pop`: sine quét 300→900 Hz 120 ms + arpeggio 3 nốt (C5 E5 G5) 0,5 s.
  - `star-shine`: arpeggio 5 nốt lên (C5–G6) với reverb giả (delay feedback .3).
  - `wrong-swipe`: square 180 Hz 90 ms ×2.
  - `jumpscare`: noise + sawtooth 90 Hz 0,8 s, volume 0.6.
- Mọi hàm an toàn khi context chưa unlock (bỏ qua, không throw).
- Tạm dừng BGM khi `visibilitychange` hidden, tiếp tục khi visible (nếu không muted).

## Nút nhạc (`src/ui/music-button.ts`)
- Góc phải trên, trạng thái muted lưu `state.muted`. Khi muted: BGM pause, SFX vẫn tắt luôn (đơn giản: tắt hết).
- Icon xoay chậm khi đang phát (CSS animation).

## Credit
- `content.music.credit` hiển thị ở màn start, font 11px, màu snow alpha .6.

## Acceptance criteria
- [ ] Trên iPhone Safari: nhạc phát ngay sau tap "Chạm để mở", không cần tap thứ hai.
- [ ] Loop không có khoảng lặng nghe rõ (dùng sprite loop của Web Audio).
- [ ] Mute/unmute giữ sau reload.
- [ ] Thiếu file SFX hoặc BGM → console warn 1 lần, không lỗi, synth fallback hoạt động.
- [ ] Jumpscare duck BGM rồi trả lại.
- [ ] Unit test: synth-sfx tạo được buffer đúng độ dài (dùng `OfflineAudioContext` trong jsdom polyfill hoặc skip với mock, ghi rõ).
