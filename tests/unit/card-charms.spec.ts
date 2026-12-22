import { describe, expect, it } from 'vitest';
import {
  CARD_CHARMS,
  CHARM_POSITIONS,
  charmPlacementsFor,
  charmsFor,
  charmStyle,
  DEFAULT_SETS,
  TOP_CARD_CHARMS,
  unitHash,
} from '@/cards/card-charms';
import {
  CHARM_KINDS,
  charmArtSvg,
  charmArtTop,
  keychainHardwareSvg,
  starPoints,
} from '@/cards/charm-svgs';

const ids = Array.from({ length: 12 }, (_, i) => i + 1);

describe('card charms config (plan 15 §3)', () => {
  it('every card id gets 2–3 charms on distinct positions with distinct kinds', () => {
    for (const id of ids) {
      const charms = charmsFor(id, false);
      expect(charms.length, `card ${id}`).toBeGreaterThanOrEqual(2);
      expect(charms.length, `card ${id}`).toBeLessThanOrEqual(3);
      expect(new Set(charms.map((c) => c.position)).size).toBe(charms.length);
      expect(new Set(charms.map((c) => c.charm)).size).toBe(charms.length);
    }
  });

  it('neighbouring cards get different sets (7 or 10 cards both look varied)', () => {
    for (const id of ids.slice(0, DEFAULT_SETS.length - 1)) {
      expect(charmPlacementsFor(id, false)).not.toEqual(charmPlacementsFor(id + 1, false));
    }
  });

  it('the top card gets its own, fuller set whatever its id', () => {
    for (const id of [7, 10]) {
      const top = charmsFor(id, true);
      expect(top.map((c) => c.charm)).toEqual(TOP_CARD_CHARMS.map((c) => c.charm));
      expect(top.length).toBeGreaterThan(charmsFor(1, false).length);
    }
  });

  it('is deterministic', () => {
    expect(charmsFor(4, false)).toEqual(charmsFor(4, false));
    expect(unitHash(3, 5)).toBe(unitHash(3, 5));
    for (const id of ids) {
      for (let i = 0; i < 8; i++) {
        const h = unitHash(id, i);
        expect(h).toBeGreaterThanOrEqual(0);
        expect(h).toBeLessThan(1);
      }
    }
  });

  it('keychains rest nearly upright; stickers lean outwards from their corner', () => {
    for (const id of ids) {
      for (const c of [...charmsFor(id, false), ...charmsFor(id, true)]) {
        expect(c.style).toBe(charmStyle(c.position));
        if (c.style === 'hang') {
          expect(Math.abs(c.tilt)).toBeLessThanOrEqual(4);
        } else {
          expect(Math.abs(c.tilt)).toBeGreaterThanOrEqual(7);
          expect(Math.abs(c.tilt)).toBeLessThanOrEqual(16);
          expect(Math.sign(c.tilt)).toBe(c.position.endsWith('l') ? -1 : 1);
        }
        expect(c.delay).toBeLessThanOrEqual(0);
        expect(c.period).toBeGreaterThanOrEqual(2.6);
        expect(c.period).toBeLessThanOrEqual(3.8);
      }
    }
  });

  it('every configured placement uses a known kind and position', () => {
    const all = [...DEFAULT_SETS.flat(), ...TOP_CARD_CHARMS, ...Object.values(CARD_CHARMS).flat()];
    for (const p of all) {
      expect(CHARM_KINDS).toContain(p.charm);
      expect(CHARM_POSITIONS).toContain(p.position);
    }
  });

  it('drops a duplicate position (first one wins)', () => {
    const cfg = CARD_CHARMS as Record<number, { charm: string; position: string }[]>;
    cfg[99] = [
      { charm: 'teddy', position: 'hang-mid' },
      { charm: 'bell', position: 'hang-mid' },
    ];
    try {
      expect(charmsFor(99, false).map((c) => c.charm)).toEqual(['teddy']);
    } finally {
      delete cfg[99];
    }
  });
});

describe('charm SVG art', () => {
  it('every kind renders as both pendant and sticker with instance-unique ids', () => {
    for (const kind of CHARM_KINDS) {
      for (const style of ['hang', 'sticker'] as const) {
        const a = charmArtSvg(kind, style, 'u1');
        const b = charmArtSvg(kind, style, 'u2');
        expect(a.startsWith('<svg')).toBe(true);
        const idsA = [...a.matchAll(/id="([^"]+)"/g)].map((m) => m[1]!);
        expect(idsA.length).toBeGreaterThan(0);
        for (const id of idsA) {
          expect(id.startsWith('u1-'), `${kind}: ${id}`).toBe(true);
          expect(b).not.toContain(`id="${id}"`);
        }
        // Every url(#…) reference points at an id defined in the same SVG.
        for (const m of a.matchAll(/url\(#([^)]+)\)/g)) expect(idsA).toContain(m[1]);
      }
      expect(charmArtTop(kind)).toBeGreaterThan(0);
      expect(charmArtTop(kind)).toBeLessThan(12);
    }
  });

  it('keychain hardware uses a unique gradient id', () => {
    expect(keychainHardwareSvg('k7')).toContain('id="k7-gold"');
    expect(keychainHardwareSvg('k7')).toContain('url(#k7-gold)');
  });

  it('starPoints alternates outer and inner radius starting at the top', () => {
    const pts = starPoints(24, 24, 10, 4);
    expect(pts).toHaveLength(10);
    expect(pts[0]).toEqual([24, 14]);
    expect(Math.hypot(pts[1]![0] - 24, pts[1]![1] - 24)).toBeCloseTo(4, 1);
  });
});
