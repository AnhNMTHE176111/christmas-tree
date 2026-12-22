import { describe, expect, it } from 'vitest';
import { content, GIFT_KINDS, validateContent } from '@/content';
import type { Content } from '@/types';

const clone = (): Content => structuredClone(content);

describe('validateContent', () => {
  it('accepts the shipped content', () => {
    expect(validateContent(content)).toEqual([]);
  });

  it('ships 10 cards with ids 1..10, both layouts, and images under images/cards', () => {
    expect(content.cards.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(content.cards.map((c) => c.layout))).toEqual(new Set(['side', 'stack']));
    for (const c of content.cards) expect(c.image).toMatch(/images\/cards\/\d\d\.webp$/);
    expect(content.cards[9]!.title).toBe('Thiệp cuối cùng');
  });

  it('ships every gift kind exactly once and 5 boxes', () => {
    expect(content.gifts.map((g) => g.kind).sort()).toEqual([...GIFT_KINDS].sort());
    expect(content.boxes.map((b) => b.id)).toEqual(['box1', 'box2', 'box3', 'box4', 'box5']);
  });

  it('reports a missing card id', () => {
    const c = clone();
    c.cards[2]!.id = 11;
    const errors = validateContent(c);
    expect(errors.some((e) => e.includes('missing card id 3'))).toBe(true);
    expect(errors.some((e) => e.includes('out of range'))).toBe(true);
  });

  it('reports a duplicate card id', () => {
    const c = clone();
    c.cards[1]!.id = 1;
    expect(validateContent(c).some((e) => e.includes('duplicate card id 1'))).toBe(true);
  });

  it('reports 9 cards', () => {
    const c = clone();
    c.cards.pop();
    expect(validateContent(c).some((e) => e.includes('expected 10 cards'))).toBe(true);
  });

  it('reports 4 gifts', () => {
    const c = clone();
    c.gifts.pop();
    expect(validateContent(c).some((e) => e.includes('expected 5 gifts'))).toBe(true);
  });

  it('reports a duplicate gift kind', () => {
    const c = clone();
    c.gifts[1]!.kind = 'jumpscare';
    expect(validateContent(c).some((e) => e.includes('duplicate gift kind jumpscare'))).toBe(true);
  });

  it('reports an empty card image and empty message', () => {
    const c = clone();
    c.cards[0]!.image = '  ';
    c.cards[0]!.message = '';
    const errors = validateContent(c);
    expect(errors).toContain('card 1: image is empty');
    expect(errors).toContain('card 1: message is empty');
  });

  it('reports an empty gift image', () => {
    const c = clone();
    c.gifts[0]!.image = '';
    expect(validateContent(c)).toContain('gift jumpscare: image is empty');
  });

  it('reports a tearSequence that is not exactly 3 directions', () => {
    const c = clone();
    (c.boxes[0] as { tearSequence: string[] }).tearSequence = ['up', 'down'];
    expect(validateContent(c).some((e) => e.includes('box1: tearSequence'))).toBe(true);
    const d = clone();
    (d.boxes[1] as { tearSequence: string[] }).tearSequence = ['up', 'down', 'sideways'];
    expect(validateContent(d).some((e) => e.includes('box2: invalid tear direction'))).toBe(true);
  });

  it('reports a wrong box count and duplicate box id', () => {
    const c = clone();
    c.boxes.push({ ...c.boxes[0]! });
    const errors = validateContent(c);
    expect(errors.some((e) => e.includes('expected 5 boxes'))).toBe(true);
    expect(errors.some((e) => e.includes('duplicate box id box1'))).toBe(true);
  });

  it('reports an invalid layout and bad music', () => {
    const c = clone();
    (c.cards[0] as { layout: string }).layout = 'grid';
    c.music.src = '';
    c.music.volume = 2;
    const errors = validateContent(c);
    expect(errors.some((e) => e.includes('invalid layout'))).toBe(true);
    expect(errors).toContain('music.src is empty');
    expect(errors.some((e) => e.includes('music.volume'))).toBe(true);
  });
});
