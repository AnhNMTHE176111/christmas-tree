/**
 * ALL hard-coded content lives here (plan 02): 10 cards, 5 gift boxes, 5 gifts, music.
 * To personalise the site, edit only this file (and drop files into public/images, public/audio).
 *
 * Image paths are relative to public/ and resolved with assetUrl() at runtime.
 */
import { BGM_CREDIT, BGM_LOOP_END, BGM_LOOP_START } from './audio/bgm-credit';
import type { CardContent, Content, GiftKind } from './types';

// TODO(owner): replace placeholder photos (Lorem Picsum) and AI-written wishes with real ones.
// Layout 'side' = portrait 3:4 photo on the left; 'stack' = landscape 4:3 photo on top.
const cards: CardContent[] = [
  {
    id: 1,
    layout: 'side',
    image: '/images/cards/01.webp', // TODO(owner)
    title: 'Thiệp số 1', // TODO(owner)
    message:
      'Giáng sinh năm nay anh không mua được tuyết, nên anh làm cho em cả một cây thông. Mỗi tấm thiệp trên cây là một điều anh muốn nói với em.', // TODO(owner)
  },
  {
    id: 2,
    layout: 'stack',
    image: '/images/cards/02.webp', // TODO(owner)
    title: 'Thiệp số 2', // TODO(owner)
    message:
      'Em biết không, điều anh thích nhất ở mùa đông là có lý do để nắm tay em lâu hơn. Mùa này lạnh thật đấy, nhưng ở cạnh em thì không.', // TODO(owner)
  },
  {
    id: 3,
    layout: 'side',
    image: '/images/cards/03.webp', // TODO(owner)
    title: 'Thiệp số 3', // TODO(owner)
    message:
      'Cảm ơn em vì những ngày bình thường nhất cũng trở nên đáng nhớ. Anh không cần phép màu Giáng sinh, anh có em rồi.', // TODO(owner)
  },
  {
    id: 4,
    layout: 'stack',
    image: '/images/cards/04.webp', // TODO(owner)
    title: 'Thiệp số 4', // TODO(owner)
    message:
      'Có những chuyện anh chưa kịp nói, có những lời anh chưa kịp cảm ơn. Thiệp này anh để dành cho tất cả những điều đó.', // TODO(owner)
  },
  {
    id: 5,
    layout: 'side',
    image: '/images/cards/05.webp', // TODO(owner)
    title: 'Thiệp số 5', // TODO(owner)
    message:
      'Nếu ông già Noel hỏi anh muốn gì, anh sẽ xin thêm thật nhiều mùa Giáng sinh giống thế này. Có em, có nhạc, có đèn nhấp nháy.', // TODO(owner)
  },
  {
    id: 6,
    layout: 'stack',
    image: '/images/cards/06.webp', // TODO(owner)
    title: 'Thiệp số 6', // TODO(owner)
    message:
      'Anh thích cách em cười khi thấy đèn Giáng sinh. Anh làm cây thông này chỉ để được thấy nụ cười đó thêm một lần nữa.', // TODO(owner)
  },
  {
    id: 7,
    layout: 'side',
    image: '/images/cards/07.webp', // TODO(owner)
    title: 'Thiệp số 7', // TODO(owner)
    message: 'Mỗi năm anh lại có thêm một lý do để biết ơn. Năm nay lý do lớn nhất là em.', // TODO(owner)
  },
  {
    id: 8,
    layout: 'stack',
    image: '/images/cards/08.webp', // TODO(owner)
    title: 'Thiệp số 8', // TODO(owner)
    message:
      'Đừng lo nếu em chưa tìm thấy hết thiệp. Cũng như anh, chúng luôn ở đâu đó quanh em thôi.', // TODO(owner)
  },
  {
    id: 9,
    layout: 'side',
    image: '/images/cards/09.webp', // TODO(owner)
    title: 'Thiệp số 9', // TODO(owner)
    message:
      'Em đã mở gần hết rồi đấy. Còn một tấm nữa ở trên đỉnh cây, nhưng nó chỉ sáng lên khi em đã đọc đủ chín tấm này. Giống như anh, chỉ sáng lên khi có em.', // TODO(owner)
  },
  {
    id: 10,
    layout: 'stack',
    image: '/images/cards/10.webp', // TODO(owner)
    title: 'Thiệp cuối cùng', // TODO(owner)
    message:
      'Chúc em một Giáng sinh thật ấm, thật vui, và thật nhiều điều để mong chờ. Cảm ơn em vì đã ở đây, năm nay và những năm sau nữa. Merry Christmas, em yêu.', // TODO(owner)
  },
];

export const content: Content = {
  recipientName: 'Em', // TODO(owner)
  cards,
  // Tear directions are fixed per box (plan 02). Gifts are assigned to boxes randomly once (plan 09).
  boxes: [
    {
      id: 'box1',
      wrapColor: '#c62828',
      ribbonColor: '#ffd54f',
      tearSequence: ['up', 'right', 'down'],
    },
    {
      id: 'box2',
      wrapColor: '#1b5e20',
      ribbonColor: '#ffebee',
      tearSequence: ['left', 'up', 'right'],
    },
    {
      id: 'box3',
      wrapColor: '#f9f1dc',
      ribbonColor: '#c62828',
      tearSequence: ['down', 'left', 'up'],
    },
    {
      id: 'box4',
      wrapColor: '#1565c0',
      ribbonColor: '#ffffff',
      tearSequence: ['right', 'down', 'left'],
    },
    {
      id: 'box5',
      wrapColor: '#ffd54f',
      ribbonColor: '#c62828',
      tearSequence: ['up', 'left', 'down'],
    },
  ],
  // TODO(owner): gift details (images / how each is shown) — see docs/requirements.md §2.
  gifts: [
    {
      kind: 'jumpscare',
      title: 'BÙM!',
      caption: 'Đùa thôi mà, đừng giận nha 😝',
      image: '/images/gifts/jumpscare.webp',
      extra: { after: '/images/gifts/jumpscare-after.webp' }, // TODO(owner): a cute photo
    },
    {
      kind: 'bts-tickets',
      title: 'Vé concert BTS',
      caption:
        'Hai vé, một cho em và một cho người ngồi cạnh em. Ngày giờ: khi nào BTS tour thì mình đi.',
      extra: { seats: '2 ghế cạnh nhau', date: 'Khi BTS tour' }, // TODO(owner)
    },
    {
      kind: 'toy',
      title: 'Một món quà... 18+',
      caption: 'Dùng cho những đêm anh đi công tác. Hoặc không. Tuỳ em.',
    },
    {
      kind: 'jungkook',
      title: 'Jungkook phiên bản giấy',
      caption: 'Anh không mời được bản thật, nên đây là bản anh in được. Tim vẫn thật nhé.',
      image: '/images/gifts/jungkook.webp', // TODO(owner): real photo
    },
    {
      kind: 'chicken-feet',
      title: 'Một hộp chân gà sả tắc',
      caption: 'Phiếu đổi 1 hộp chân gà sả tắc, giao tận tay, không giới hạn thời hạn.',
      image: '/images/gifts/chicken-feet.webp', // TODO(owner): real photo
    },
  ],
  // Default track: "Jingle Bells Calm" – Kevin MacLeod, CC BY 4.0 (details in src/audio/bgm-credit.ts).
  // TODO(owner): to use your own song, replace public/audio/bgm.mp3, write its credit here and set
  // loopStart/loopEnd (seconds) to the part that should loop, or delete both to loop the whole file.
  music: {
    src: '/audio/bgm.mp3',
    volume: 0.5,
    loopStart: BGM_LOOP_START,
    loopEnd: BGM_LOOP_END,
    credit: BGM_CREDIT,
  },
};

export const CARD_COUNT = 10;
export const TOP_CARD_ID = 10;
export const BOX_COUNT = 5;
export const GIFT_KINDS: readonly GiftKind[] = [
  'jumpscare',
  'bts-tickets',
  'toy',
  'jungkook',
  'chicken-feet',
];
const SWIPE_DIRS = new Set(['up', 'down', 'left', 'right']);

/** Returns a list of human-readable problems; [] means the content is valid (plan 02). */
export function validateContent(c: Content): string[] {
  const errors: string[] = [];
  if (!c.recipientName?.trim()) errors.push('recipientName is empty');

  if (c.cards.length !== CARD_COUNT)
    errors.push(`expected ${CARD_COUNT} cards, got ${c.cards.length}`);
  const ids = new Set<number>();
  for (const card of c.cards) {
    if (!Number.isInteger(card.id) || card.id < 1 || card.id > CARD_COUNT)
      errors.push(`card id ${card.id} out of range 1..${CARD_COUNT}`);
    if (ids.has(card.id)) errors.push(`duplicate card id ${card.id}`);
    ids.add(card.id);
    if (!card.image?.trim()) errors.push(`card ${card.id}: image is empty`);
    if (!card.message?.trim()) errors.push(`card ${card.id}: message is empty`);
    if (card.layout !== 'side' && card.layout !== 'stack')
      errors.push(`card ${card.id}: invalid layout "${String(card.layout)}"`);
  }
  for (let id = 1; id <= CARD_COUNT; id++) if (!ids.has(id)) errors.push(`missing card id ${id}`);

  if (c.boxes.length !== BOX_COUNT)
    errors.push(`expected ${BOX_COUNT} boxes, got ${c.boxes.length}`);
  const boxIds = new Set<string>();
  for (const box of c.boxes) {
    if (!box.id?.trim()) errors.push('box with empty id');
    if (boxIds.has(box.id)) errors.push(`duplicate box id ${box.id}`);
    boxIds.add(box.id);
    if (!Array.isArray(box.tearSequence) || box.tearSequence.length !== 3)
      errors.push(`box ${box.id}: tearSequence must have exactly 3 directions`);
    else if (!box.tearSequence.every((d) => SWIPE_DIRS.has(d)))
      errors.push(`box ${box.id}: invalid tear direction`);
    if (!box.wrapColor?.trim() || !box.ribbonColor?.trim())
      errors.push(`box ${box.id}: empty color`);
  }

  if (c.gifts.length !== BOX_COUNT)
    errors.push(`expected ${BOX_COUNT} gifts, got ${c.gifts.length}`);
  const kinds = new Set<string>();
  for (const gift of c.gifts) {
    if (kinds.has(gift.kind)) errors.push(`duplicate gift kind ${gift.kind}`);
    kinds.add(gift.kind);
    if (!gift.title?.trim()) errors.push(`gift ${gift.kind}: title is empty`);
    if (gift.image !== undefined && !gift.image.trim())
      errors.push(`gift ${gift.kind}: image is empty`);
  }

  if (!c.music.src?.trim()) errors.push('music.src is empty');
  if (!(c.music.volume >= 0 && c.music.volume <= 1))
    errors.push('music.volume must be within 0..1');
  return errors;
}

export function cardById(id: number, c: Content = content): CardContent | undefined {
  return c.cards.find((card) => card.id === id);
}
