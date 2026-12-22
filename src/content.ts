/**
 * ALL hard-coded content lives here (plan 02): 7 cards, 5 gift boxes, 5 gifts, music.
 * To personalise the site, edit only this file (and drop files into public/images, public/audio).
 *
 * Image paths are relative to public/ and resolved with assetUrl() at runtime.
 */
import { BGM_CREDIT, BGM_LOOP_END, BGM_LOOP_START } from './audio/bgm-credit';
import type { CardContent, Content, GiftKind } from './types';

// Photos: the owner's own (Google Drive, 2026-12-22), resized to WebP by `npm run assets:optimize`.
// Card 7 (top) is pre-cropped to 4:3 because the top card always uses the 'stack' layout.
// TODO(owner): the wishes were written by Claude from what each photo shows; edit freely.
// Layout 'side' = portrait 3:4 photo on the left; 'stack' = landscape 4:3 photo on top.
const cards: CardContent[] = [
  {
    id: 1,
    layout: 'stack',
    image: '/images/cards/01.webp',
    title: 'Chú gà bông của anh', // TODO(owner)
    message:
      'Anh đeo kính râm cho ra dáng ngầu, nhưng em nhìn kỹ mà xem: mắt anh đâu có nhìn ống kính, toàn nhìn em thôi. Chiếc mũ gà bông ấy là món phụ kiện đáng yêu nhất thế giới, vì người đội nó là em.', // TODO(owner)
  },
  {
    id: 2,
    layout: 'stack',
    image: '/images/cards/02.webp',
    title: 'Hai đội, một hàng ghế', // TODO(owner)
    message:
      'Anh mặc áo Tây Ban Nha, em mặc áo Argentina, vậy mà vẫn ngồi chung một hàng ghế. Đội nào thắng cũng được, vì người thắng lớn nhất hôm đó là anh: được ngồi cạnh em suốt cả buổi.', // TODO(owner)
  },
  {
    id: 3,
    layout: 'side',
    image: '/images/cards/03.webp',
    title: 'Cõng em đi khắp nơi', // TODO(owner)
    message:
      'Bột màu dính đầy áo, cát dính đầy chân, hai đứa mặc quần đôi đỏ rực, còn em ngồi trên lưng anh giơ tay chiến thắng. Anh hứa sẽ cõng em thêm thật nhiều chặng đường nữa, mỏi mấy cũng không thả em xuống đâu.', // TODO(owner)
  },
  {
    id: 4,
    layout: 'stack',
    image: '/images/cards/04.webp',
    title: 'Nắng chiều hôm ấy', // TODO(owner)
    message:
      'Một cánh cổng cổ kính, chút nắng vàng cuối ngày, và em đứng cạnh anh với bím tóc dài. Chẳng có gì đặc biệt cả, vậy mà anh nhớ mãi. Anh mong mình còn thật nhiều buổi chiều bình yên như thế, cùng nhau.', // TODO(owner)
  },
  {
    id: 5,
    layout: 'side',
    image: '/images/cards/05.webp',
    title: 'Một chút máu, cả trái tim', // TODO(owner)
    message:
      'Hôm đó hai đứa cùng đi hiến máu, mỗi người một miếng bông dán trên tay, ngồi ăn bánh uống sữa như hai đứa trẻ được thưởng. Anh tự hào về em lắm. Máu thì anh chia cho người lạ một ít, còn trái tim thì anh để dành hết cho em.', // TODO(owner)
  },
  {
    id: 6,
    layout: 'side',
    image: '/images/cards/06.webp',
    title: 'Người mẫu phía sau', // TODO(owner)
    message:
      'Em chụp selfie nghiêm túc, còn anh ở phía sau vuốt tóc tạo dáng như người mẫu. Anh chỉ cần được ở trong khung hình của em như thế: không cần đứng giữa, chỉ cần ở ngay sau lưng, để lúc nào em quay lại cũng thấy anh.', // TODO(owner)
  },
  {
    id: 7,
    layout: 'stack',
    image: '/images/cards/07.webp',
    title: 'Thiệp cuối cùng', // TODO(owner)
    message:
      'Đây là tấm ảnh anh thích nhất, nên anh treo nó lên đỉnh cây. Em có để ý không, lần nào em thơm lên má, anh cũng cười ngố y như thế này. Chúc em một Giáng sinh thật ấm, thật vui. Cảm ơn em vì đã ở đây, năm nay và những năm sau nữa. Merry Christmas, Nguyệt của anh.', // TODO(owner)
  },
];

export const content: Content = {
  recipientName: 'Nguyệt',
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
      // Real photo is in (owner, 2026-12-22; was TODO(owner)): background removed, transparent WebP.
      image: '/images/gifts/jungkook.webp',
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
  // Background ring around the tree (plan 16): LED sign + 5 places that matter to us.
  // TODO(owner): edit the LED sign text and the name plates of the places here.
  backdrop: {
    sign: { line1: 'Merry Christmas', line2: 'Nguyệt' }, // line2 defaults to recipientName
    showLabels: true,
    labels: {
      'thang-long-capital': 'Thăng Long\nCapital',
      'fpt-university': 'Đại học\nFPT',
      'dai-hoc-cong-doan': 'Đại học\nCông đoàn',
      'tay-ho-riverview': 'Tây Hồ\nRiverview',
      homestay: 'Homestay',
    },
  },
};

export const CARD_COUNT = 7;
/** The last card hangs on the star and unlocks once every other card has been read. */
export const TOP_CARD_ID = CARD_COUNT;
export const HANGING_CARD_COUNT = CARD_COUNT - 1;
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
