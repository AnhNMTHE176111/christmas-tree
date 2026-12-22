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

## Ghi chú implement (Opus, 2026-12-22, M5 – audio, làm trong worktree riêng, chưa nối vào main.ts)

### File
- `src/audio/audio.ts` – `createAudio(music, opts)` (singleton-style: tạo mới thì dispose cái cũ; `getAudio()` trả instance hiện tại). API: `unlock()`, `playBgm()`, `pauseBgm()`, `setMuted()/isMuted()/toggleMuted()`, `isPlaying()`, `isUnlocked()`, `sfx(name, opts)`, `duck(ms)`, `onChange(cb)`, `snapshot()` (cho debug API/e2e: `unlocked, muted, playing, bgmLoaded, bgmFailed, ducked, lastSfx, sfxCount`), `dispose()`.
- `src/audio/sfx-names.ts` – `SFX_NAMES`, `SfxName`, `SfxOptions { rate?, volume?, variant? }`, `SfxFn`. **Tham số thứ 2 nhận `number` (= variant) hoặc object**, nên `audio.sfx` gán thẳng được cho `CardsFlowDeps.sfx` và `TearFlowDeps.sfx` (`(name, variant?)`), không cần wrapper.
- `src/audio/synth-sfx.ts` – recipe khai báo (voice + envelope + filter + echo) cho cả 7 SFX theo danh sách ở trên; `paper-tear` có 3 biến thể pitch (×1 / ×1.15 / ×1.32 theo step 0..2).
- `src/audio/bgm-credit.ts` – `BGM_CREDIT`, `BGM_CREDIT_FULL`, `BGM_LOOP_START`, `BGM_LOOP_END`.
- `src/ui/music-button.ts` + `src/ui/music-button.css` (CSS import ngay trong module). Thêm 3 chuỗi vào `src/ui/strings.ts` (`musicButton`, `musicOnTitle`, `musicOffTitle`).
- `public/audio/bgm.mp3` (1,6 MB).

### Nhạc nền đã chọn
- **"Jingle Bells Calm" – Kevin MacLeod (incompetech.com)**, tải từ `https://incompetech.com/music/royalty-free/mp3-royaltyfree/Jingle%20Bells%20Calm.mp3`.
- License: **Creative Commons Attribution 4.0** (http://creativecommons.org/licenses/by/4.0/). Credit đầy đủ theo mẫu incompetech:
  `"Jingle Bells Calm" Kevin MacLeod (incompetech.com) / Licensed under Creative Commons: By Attribution 4.0 License / http://creativecommons.org/licenses/by/4.0/`
- Credit ngắn cho màn start (`content.music.credit`): `Nhạc: "Jingle Bells Calm" – Kevin MacLeod (incompetech.com) · CC BY 4.0`.
- Đã xử lý bằng ffmpeg: cắt 0,6 s – 137,2 s (bỏ lặng đầu/cuối, bản gốc có 5 s lặng ở cuối), +11 dB (bản gốc rất nhỏ: −29 LUFS, peak −12,7 dB → peak −1,9 dB), MP3 96 kbps stereo, bỏ ảnh bìa. Dài 136,6 s.
- Loop: `loopStart: 3.85, loopEnd: 136.4` (bỏ đoạn intro 3,3 s + 0,6 s nghỉ, kết thúc ngay trước đuôi lặng) → sprite Howler loop gapless. Hệ quả: lần phát đầu cũng bắt đầu từ 3,85 s (Howler sprite không có "intro rồi loop"); chấp nhận.
- TODO(owner): muốn đổi bài thì thả file vào `public/audio/bgm.mp3`, sửa `credit`, và sửa/xoá `loopStart/loopEnd`.

### Lệch so với plan (phương án nhỏ nhất)
1. **Synth render bằng JS thuần, không dùng `OfflineAudioContext`.** Recipe được render sample-by-sample (oscillator, noise seed cố định, biquad RBJ, delay feedback) ra `Float32Array`, rồi copy vào `AudioBuffer` qua `ctx.createBuffer` (cache theo name+variant). Lý do: test được toàn bộ (độ dài buffer, peak, không NaN, envelope) mà không cần polyfill Web Audio; tránh `OfflineAudioContext` (async, Safari cũ có tiền tố). Render < 1,5 s mono ≈ vài ms lần đầu.
2. **SFX file là opt-in** qua `opts.sfxFiles` (vd `{ 'tap-bell': '/audio/sfx/tap-bell.mp3' }`); mặc định không có → dùng synth. Không "dò" file `public/audio/sfx/*.mp3` vì 404 sẽ sinh `console.error` làm fail e2e (helpers bắt console error). File lỗi load → warn 1 lần + rơi về synth.
3. Synth phát trực tiếp qua `Howler.ctx` → `GainNode` → `Howler.masterGain` (nên `Howler.mute()` cũng tắt luôn). `unlock()` đặt `Howler.autoSuspend = false` vì synth không đi qua cơ chế auto-resume của Howler; thêm nữa `sfx()` tự `resume()` nếu context đang suspended.
4. `duck(ms)`: fade 150 ms về `min(0.2, music.volume)` (tuyệt đối), giữ `ms`, rồi fade 300 ms về `music.volume`. Gọi chồng thì kéo dài cửa sổ, chỉ restore 1 lần. Reveal jumpscare hiện chưa gọi duck → ở integration bọc `sfx` (xem snippet).
5. `unlock()` gọi `ctx.resume()` **và** `play()` đồng bộ trong gesture (iOS), trả promise không bao giờ treo (race với timeout 1 s). Gọi lần 2 trả lại promise cũ.
6. `aria-pressed="true"` = **nhạc đang bật**. Khi bấm nút để bật nhạc mà audio chưa unlock (vd debug `skipStart`) thì nút tự gọi `unlock()` (click là user gesture).
7. Nút nhạc `z-index: 12` (dưới card overlay 20 / reveal 22 / toast 30) để overlay modal che được nó.

### Integration snippet cho `src/main.ts`
```ts
import { createAudio } from '@/audio/audio';
import { createMusicButton } from '@/ui/music-button';

// sau khi có `store` và `uiRoot`, TRƯỚC createCardsFlow/createGiftsFlow:
const audio = createAudio(content.music, { muted: store.get().muted });
const sfx: typeof audio.sfx = (name, opts) => {
  if (name === 'jumpscare') audio.duck(1800); // scare 1,5 s + đuôi
  audio.sfx(name, opts);
};

const cards = createCardsFlow({ /* ...như cũ... */ sfx });
const gifts = createGiftsFlow({ /* ...như cũ... */ sfx });

createMusicButton(uiRoot, audio, {
  initialMuted: store.get().muted,
  onToggle: (muted) => store.setMuted(muted),
});

// Start screen (plan 10), trong handler tap "Chạm để mở" — gọi ĐỒNG BỘ, không await trước nó:
startButton.addEventListener('click', () => {
  void audio.unlock();
  // ...ẩn start screen, chạy intro camera...
});

// Debug API (plan 11): skipStart không unlock audio (headless im lặng); có thể expose
//   audio: () => audio.snapshot()
// để e2e kiểm lastSfx / muted / playing.
```
Và trong `src/content.ts`:
```ts
import { BGM_CREDIT, BGM_LOOP_END, BGM_LOOP_START } from '@/audio/bgm-credit';
music: { src: '/audio/bgm.mp3', volume: 0.5, loopStart: BGM_LOOP_START, loopEnd: BGM_LOOP_END, credit: BGM_CREDIT },
```
(hoặc chép literal: `loopStart: 3.85, loopEnd: 136.4`.)

### Test
- `tests/unit/synth-sfx.spec.ts` (node): toán envelope/sweep/sawtooth/biquad/noise thuần; mỗi `SfxName` có recipe; render từng SFX đúng độ dài `round(duration × sampleRate)`, peak = `level`, không NaN, cuối buffer ~0; cache theo (name, variant); context hỏng → null, không throw.
- `tests/unit/audio.spec.ts` (jsdom, `vi.mock('howler')`): mọi hàm no-op trước unlock; thiếu BGM / `src` rỗng / không có AudioContext / tên SFX lạ → warn 1 lần, không throw; unlock fade 0 → volume trong 1,5 s; sprite loop; pause/resume cùng sound id; visibilitychange; mute semantics; duck + restore với fake timers; dispose; singleton.
- `tests/unit/music-button.spec.ts` (jsdom): `data-testid`, `aria-pressed`, `initialMuted`, `onToggle`, unlock khi bật lại, sync khi audio đổi từ nơi khác, dispose.
- Smoke thủ công bằng Playwright Chromium (trang tạm, không commit): BGM load + phát (`bgmLoaded: true, playing: true`), 7 SFX synth chạy, duck, nút đổi `aria-pressed`, không có console error.
- Acceptance "phát ngay trên iPhone Safari" và "loop không có khoảng lặng" cần nghe thử trên máy thật sau khi nối start screen (plan 10).

### Ghi chú implement (2026-12-22): nhạc im trên iPhone Safari

Chủ dự án báo: link GitHub Pages mở trên iPhone Safari không có nhạc, kể cả khi đã bấm nút nhạc; trên trình duyệt máy tính vẫn có nhạc.
Nguyên nhân gần như chắc chắn: Howler dùng Web Audio (`html5: false`), và iOS phát Web Audio trong audio session "ambient", nên **công tắc gạt im lặng** bên hông iPhone tắt luôn tiếng (máy tính không có công tắc này).
Sửa: `unlock()` đặt `navigator.audioSession.type = 'playback'` (Safari 16.4+) **trước** khi resume AudioContext, để trang phát nhạc như ứng dụng nghe nhạc, bất kể công tắc gạt.
Unit test bao phủ; e2e headless không có công tắc gạt nên cần xác nhận trên iPhone thật.
