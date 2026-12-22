# 09 · State & persistence

## Mục tiêu
Một store nhỏ, lưu `localStorage`, có version, có reset, có event để UI/3D phản ứng.

## Schema (`src/state/store.ts`)

```ts
export interface PersistedState {
  version: 1;
  seed: number;                       // random lần đầu, dùng cho vị trí thiệp, xoay hộp, giftMap
  viewedCards: number[];              // id 1..10 đã mở
  topUnlocked: boolean;               // đã đủ 9 thiệp
  giftMap: Record<string, GiftKind>;  // boxId → kind
  openedBoxes: string[];
  muted: boolean;
  seenHint: boolean;
  firstVisitAt: string;               // ISO
}
```
Key: `xmas-tree:v1`.

## API
- `loadState(content): PersistedState` — đọc, validate (zod-lite tự viết hoặc kiểm tra tay), nếu hỏng/thiếu → tạo mới (seed = `crypto.getRandomValues`), nếu `giftMap` thiếu/không khớp danh sách kind trong content → sinh lại giftMap (shuffle bằng seeded RNG) nhưng giữ các field khác.
- `store.get()`, `store.set(partial)`, `store.subscribe(fn)`; mỗi `set` ghi `localStorage` (debounce 50 ms) và emit.
- Hành động có tên: `markCardViewed(id)`, `unlockTop()`, `markBoxOpened(id)`, `setMuted(b)`, `setSeenHint()`, `reset()`.
- Derived: `viewedCount19()` = số id trong 1..9; `isTopUnlocked()`; `isBoxOpened(id)`; `allBoxesOpened()`.
- `seededRng(seed)` (`mulberry32`) + `shuffle(arr, rng)` trong `src/state/rng.ts`, có unit test xác định (cùng seed → cùng kết quả).

## Reset
- `?reset=1` trong URL → xoá key rồi redirect bỏ query (hữu ích cho chủ dự án test lại và cho e2e).
- Debug API `__xmas.reset()`.

## Acceptance criteria
- [ ] Reload giữ nguyên: thiệp đã xem, ngôi sao unlocked, hộp đã mở, giftMap, muted, seed.
- [ ] localStorage bị hỏng (chuỗi rác) → app vẫn chạy với state mới, không lỗi.
- [ ] Đổi danh sách quà trong content (thêm/bớt kind) → giftMap tự sinh lại, không crash.
- [ ] Safari private mode (localStorage throw) → fallback in-memory, console warn 1 lần.
- [ ] Unit test đầy đủ cho store và rng.
