import type { CardContent } from '@/types';

/**
 * Folds a label for comparison: lower case, Vietnamese diacritics removed (đ → d), and everything
 * that is not a letter or digit dropped. "THIỆP SỐ 3", "Thiệp số 3" and "thiep so 3." all fold to
 * "thiepso3".
 */
export function foldLabel(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * The big title is shown only when it says something the "THIỆP SỐ N" header does not
 * (plan 15 §1): hidden when missing, blank, or just the card number again.
 */
export function shouldShowTitle(card: Pick<CardContent, 'id' | 'title'>): boolean {
  const folded = foldLabel(card.title ?? '');
  if (folded === '') return false;
  const id = String(card.id);
  return ![`thiepso${id}`, `thiep${id}`, `so${id}`, id].includes(folded);
}
