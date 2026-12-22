/**
 * Hand-drawn inline SVG art for the card charms (plan 15 §3). Every piece is drawn in a 48×48
 * viewBox with its own gradients; ids are prefixed per instance so several charms (and the rest of
 * the page) never share a gradient/filter id. Illustrations keep their own palette on purpose
 * (like the gift assets); UI colours still come from the design tokens.
 *
 * The same art is used twice:
 * - 'hang': an enamel keychain pendant with a gold metal rim, on a split ring + short chain;
 * - 'sticker': a die-cut vinyl sticker with a white border and a soft shadow.
 * Both outlines come from an SVG filter (dilated alpha), so any art gets a clean rim for free.
 */

export const CHARM_KINDS = [
  'teddy',
  'pine',
  'bts',
  'heart',
  'mic',
  'snowflake',
  'candy-cane',
  'bell',
  'star',
  'gingerbread',
  'mitten',
] as const;

export type CharmKind = (typeof CHARM_KINDS)[number];

export type CharmStyle = 'hang' | 'sticker';

interface CharmArt {
  /** Accessible-free description for maintainers (charms are decorative, aria-hidden). */
  label: string;
  /** Topmost y of the art in the 48×48 viewBox: where the chain's jump ring attaches. */
  top: number;
  /** Art markup; `p` prefixes every id. */
  draw(p: string): string;
}

/** Points of a 5-point star, starting at the top, alternating outer/inner radius. */
export function starPoints(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([round(cx + r * Math.cos(a)), round(cy + r * Math.sin(a))]);
  }
  return pts;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function poly(pts: [number, number][]): string {
  return pts.map(([x, y]) => `${x},${y}`).join(' ');
}

/** Faceted (bevelled) gold star: light and dark half of every arm. */
function bevelStar(p: string, cx: number, cy: number, outer: number, inner: number): string {
  const pts = starPoints(cx, cy, outer, inner);
  let facets = '';
  for (let i = 0; i < 10; i += 2) {
    const tip = pts[i]!;
    const left = pts[(i + 9) % 10]!;
    const right = pts[(i + 1) % 10]!;
    facets += `<polygon points="${poly([[cx, cy], left, tip])}" fill="url(#${p}sl)"/>`;
    facets += `<polygon points="${poly([[cx, cy], tip, right])}" fill="url(#${p}sd)"/>`;
  }
  return `
    <defs>
      <linearGradient id="${p}sl" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff6c4"/><stop offset="1" stop-color="#ffd166"/>
      </linearGradient>
      <linearGradient id="${p}sd" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#f2b638"/><stop offset="1" stop-color="#c98a16"/>
      </linearGradient>
    </defs>
    <polygon points="${poly(pts)}" fill="#e7a92a" stroke="#e7a92a" stroke-width="2.6" stroke-linejoin="round"/>
    ${facets}`;
}

const ART: Record<CharmKind, CharmArt> = {
  teddy: {
    label: 'teddy bear',
    top: 5,
    draw: (p) => `
      <defs>
        <radialGradient id="${p}fur" cx="40%" cy="32%" r="72%">
          <stop offset="0" stop-color="#d39e66"/><stop offset=".6" stop-color="#a26a37"/><stop offset="1" stop-color="#734522"/>
        </radialGradient>
        <radialGradient id="${p}muz" cx="50%" cy="30%" r="70%">
          <stop offset="0" stop-color="#fbebd2"/><stop offset="1" stop-color="#dcb98d"/>
        </radialGradient>
      </defs>
      <circle cx="12.5" cy="14" r="7" fill="url(#${p}fur)"/>
      <circle cx="35.5" cy="14" r="7" fill="url(#${p}fur)"/>
      <circle cx="12.8" cy="14.3" r="3.7" fill="#eab79c"/>
      <circle cx="35.2" cy="14.3" r="3.7" fill="#eab79c"/>
      <ellipse cx="24" cy="27.5" rx="16" ry="14.8" fill="url(#${p}fur)"/>
      <ellipse cx="24" cy="33" rx="8" ry="6.3" fill="url(#${p}muz)"/>
      <ellipse cx="24" cy="30.3" rx="3.2" ry="2.3" fill="#3a2216"/>
      <ellipse cx="23" cy="29.7" rx="1" ry=".6" fill="#fff" opacity=".7"/>
      <path d="M24 32.4v2.1M24 34.5c-1.2 1.5-3.1 1.5-4 .4M24 34.5c1.2 1.5 3.1 1.5 4 .4" stroke="#3a2216" stroke-width="1.15" fill="none" stroke-linecap="round"/>
      <circle cx="17.3" cy="25" r="2.1" fill="#24140c"/>
      <circle cx="30.7" cy="25" r="2.1" fill="#24140c"/>
      <circle cx="18" cy="24.2" r=".75" fill="#fff"/>
      <circle cx="31.4" cy="24.2" r=".75" fill="#fff"/>
      <ellipse cx="13" cy="31" rx="2.8" ry="1.7" fill="#ff8fa3" opacity=".6"/>
      <ellipse cx="35" cy="31" rx="2.8" ry="1.7" fill="#ff8fa3" opacity=".6"/>
      <path d="M36 8.6 31.2 5.4v6.4zM36 8.6l4.8-3.2v6.4z" fill="#d62839" stroke="#d62839" stroke-width="1" stroke-linejoin="round"/>
      <circle cx="36" cy="8.6" r="1.8" fill="#a51d2d"/>
      <ellipse cx="17" cy="18.5" rx="5.5" ry="2.6" fill="#fff" opacity=".2" transform="rotate(-28 17 18.5)"/>`,
  },
  pine: {
    label: 'little pine tree',
    top: 3,
    draw: (p) => {
      const tree = 'M24 9 33 19.5H29l7.5 9.5H32l7 9.5H9l7-9.5h-4.5L19 19.5h-4z';
      return `
      <defs>
        <linearGradient id="${p}pn" x1="8" y1="6" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#4fb57c"/><stop offset=".55" stop-color="#1f7a4d"/><stop offset="1" stop-color="#0f4a2c"/>
        </linearGradient>
      </defs>
      <rect x="21" y="37" width="6" height="7" rx="1.6" fill="#7a4a26"/>
      <path d="${tree}" fill="url(#${p}pn)" stroke="url(#${p}pn)" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M17.5 21.5c4 2.2 9 2.2 13-.6M14.5 31c6 3 13 3 19.5-.8" stroke="#ffd166" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".95"/>
      <circle cx="20" cy="26.5" r="1.9" fill="#e63946"/><circle cx="29" cy="25" r="1.7" fill="#ffd166"/>
      <circle cx="17" cy="35.5" r="1.9" fill="#ffd166"/><circle cx="26" cy="35" r="2" fill="#e63946"/>
      <circle cx="32.5" cy="34" r="1.6" fill="#8fd3ff"/><circle cx="24.5" cy="18.5" r="1.5" fill="#8fd3ff"/>
      <circle cx="19.6" cy="26" r=".6" fill="#fff" opacity=".8"/><circle cx="25.6" cy="34.4" r=".6" fill="#fff" opacity=".8"/>
      ${bevelStar(p, 24, 8.2, 5.6, 2.5)}`;
    },
  },
  bts: {
    label: 'BTS logo (two doors)',
    top: 4.5,
    draw: (p) => `
      <defs>
        <radialGradient id="${p}bg" cx="38%" cy="28%" r="80%">
          <stop offset="0" stop-color="#b48cff"/><stop offset=".55" stop-color="#7a45d6"/><stop offset="1" stop-color="#4a2196"/>
        </radialGradient>
        <linearGradient id="${p}dr" x1="10" y1="10" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e2d6ff"/>
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="19.5" fill="url(#${p}bg)"/>
      <circle cx="24" cy="24" r="17" fill="none" stroke="#d9c4ff" stroke-width=".8" opacity=".7"/>
      <path d="M12.5 12.5 21.6 17v14l-9.1 4.5z" fill="url(#${p}dr)" stroke="url(#${p}dr)" stroke-width=".8" stroke-linejoin="round"/>
      <path d="M35.5 12.5 26.4 17v14l9.1 4.5z" fill="url(#${p}dr)" stroke="url(#${p}dr)" stroke-width=".8" stroke-linejoin="round"/>
      <path d="M9.5 19C11 11.5 17 6.8 24 6.8s12.5 4 14 8.5C30 11.8 18 12.5 9.5 19z" fill="#fff" opacity=".22"/>`,
  },
  heart: {
    label: 'purple heart (borahae)',
    top: 8,
    draw: (p) => `
      <defs>
        <radialGradient id="${p}ht" cx="36%" cy="30%" r="78%">
          <stop offset="0" stop-color="#e3ccff"/><stop offset=".45" stop-color="#a66cf0"/><stop offset="1" stop-color="#5b23a8"/>
        </radialGradient>
      </defs>
      <path d="M24 42C10.5 32.5 5 24.5 6.8 16.8 8.6 9.4 18.4 7.6 24 15c5.6-7.4 15.4-5.6 17.2 1.8C43 24.5 37.5 32.5 24 42z" fill="url(#${p}ht)"/>
      <path d="M11.5 15.5c1.6-3.6 6-4.6 8.6-2.2" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".7"/>
      <circle cx="12" cy="20.5" r="1.3" fill="#fff" opacity=".65"/>
      <path d="M35 10.5l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z" fill="#fff"/>`,
  },
  mic: {
    label: 'microphone',
    top: 4,
    draw: (p) => `
      <defs>
        <radialGradient id="${p}hd" cx="36%" cy="30%" r="75%">
          <stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#d4d7e2"/><stop offset="1" stop-color="#8b90a3"/>
        </radialGradient>
        <linearGradient id="${p}hn" x1="18" y1="0" x2="30" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#4b3478"/><stop offset=".45" stop-color="#8b63d0"/><stop offset="1" stop-color="#2e1d50"/>
        </linearGradient>
        <linearGradient id="${p}gd" x1="0" y1="24" x2="0" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#fff0b8"/><stop offset=".5" stop-color="#ffd166"/><stop offset="1" stop-color="#c98a16"/>
        </linearGradient>
        <clipPath id="${p}cl"><circle cx="24" cy="14.5" r="10"/></clipPath>
      </defs>
      <path d="M19.4 28h9.2l-2.1 14.2a2.5 2.5 0 0 1-5 0z" fill="url(#${p}hn)"/>
      <path d="M22.6 36.5c-.9-.9-.2-2.2.9-1.6.4.2.5.4.5.4s.1-.2.5-.4c1.1-.6 1.8.7.9 1.6L24 37.8z" fill="#e3ccff"/>
      <rect x="18.2" y="23.6" width="11.6" height="5.4" rx="1.6" fill="url(#${p}gd)"/>
      <circle cx="24" cy="14.5" r="10" fill="url(#${p}hd)"/>
      <g clip-path="url(#${p}cl)" stroke="#7d8296" stroke-width=".7" opacity=".55">
        <path d="M13 9h22M13 12h22M13 15h22M13 18h22M13 21h22M17 4v22M20 4v22M23 4v22M26 4v22M29 4v22M32 4v22"/>
      </g>
      <path d="M14.2 15.5h19.6" stroke="#a7acbd" stroke-width="1.6"/>
      <ellipse cx="20" cy="10" rx="3.6" ry="2.2" fill="#fff" opacity=".75" transform="rotate(-30 20 10)"/>`,
  },
  snowflake: {
    label: 'snowflake',
    top: 4,
    draw: (p) => {
      const arm = `<path d="M24 24V6.5M24 11.5l-3.6-3.2M24 11.5l3.6-3.2M24 17.5l-4.6-3.9M24 17.5l4.6-3.9"/>`;
      const arms = [0, 60, 120, 180, 240, 300]
        .map((a) => `<g transform="rotate(${a} 24 24)">${arm}</g>`)
        .join('');
      return `
      <defs>
        <linearGradient id="${p}ic" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#bfe6ff"/><stop offset="1" stop-color="#5aa9e6"/>
        </linearGradient>
      </defs>
      <g stroke="url(#${p}ic)" stroke-width="3" stroke-linecap="round" fill="none">${arms}</g>
      <circle cx="24" cy="24" r="4.2" fill="url(#${p}ic)"/>
      <circle cx="24" cy="24" r="1.8" fill="#ffffff"/>`;
    },
  },
  'candy-cane': {
    label: 'candy cane',
    top: 5.5,
    draw: (p) => {
      const d = 'M29.5 42V17a7.5 7.5 0 0 0-15 0v2.5';
      return `
      <defs>
        <linearGradient id="${p}cc" x1="0" y1="0" x2="48" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ead9d9"/>
        </linearGradient>
      </defs>
      <path d="${d}" stroke="url(#${p}cc)" stroke-width="7" fill="none" stroke-linecap="round"/>
      <path d="${d}" stroke="#e63946" stroke-width="7" fill="none" stroke-dasharray="3.4 3.6"/>
      <path d="M27.9 41V17.4a5.8 5.8 0 0 0-3.4-5.3" stroke="#fff" stroke-width="1.3" fill="none" stroke-linecap="round" opacity=".75"/>
      <path d="M29.5 26.5 24.3 23v7zM29.5 26.5l5.2-3.5v7z" fill="#1f7a4d" stroke="#1f7a4d" stroke-width="1" stroke-linejoin="round"/>
      <circle cx="29.5" cy="26.5" r="1.9" fill="#155c39"/>`;
    },
  },
  bell: {
    label: 'jingle bell',
    top: 4.5,
    draw: (p) => `
      <defs>
        <linearGradient id="${p}bl" x1="10" y1="0" x2="38" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#c98a16"/><stop offset=".3" stop-color="#ffe28a"/><stop offset=".55" stop-color="#ffd166"/><stop offset="1" stop-color="#b47710"/>
        </linearGradient>
      </defs>
      <circle cx="24" cy="40" r="3.4" fill="#9c6a0e"/>
      <path d="M24 10c-7.5 0-10.5 6.5-10.5 14 0 6.5-2.3 9.3-4.6 11.8h30.2c-2.3-2.5-4.6-5.3-4.6-11.8 0-7.5-3-14-10.5-14z" fill="url(#${p}bl)"/>
      <rect x="8" y="34.6" width="32" height="4.6" rx="2.3" fill="#d99a1e"/>
      <rect x="10" y="35.3" width="28" height="1.3" rx=".65" fill="#ffe9a6" opacity=".8"/>
      <path d="M17.6 16.5c-1.5 2.6-1.9 6.4-1.9 10" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".6"/>
      <path d="M24 9.5c-3.8-4.6-10.5-3.4-11 .8 3.6-1.1 7.2-.6 11-.8z" fill="#2d8a57"/>
      <path d="M24 9.5c3.8-4.6 10.5-3.4 11 .8-3.6-1.1-7.2-.6-11-.8z" fill="#1f7a4d"/>
      <circle cx="22.2" cy="9.4" r="2" fill="#e63946"/><circle cx="25.8" cy="9.4" r="2" fill="#e63946"/><circle cx="24" cy="7.2" r="2" fill="#d62839"/>
      <circle cx="21.6" cy="8.8" r=".6" fill="#fff" opacity=".8"/>`,
  },
  star: {
    label: 'gold star',
    top: 3.5,
    draw: (p) => `${bevelStar(p, 24, 25.5, 20, 8.6)}
      <circle cx="17.5" cy="19.5" r="1.2" fill="#fff" opacity=".9"/>`,
  },
  gingerbread: {
    label: 'gingerbread man',
    top: 3.5,
    draw: (p) => `
      <defs>
        <linearGradient id="${p}gb" x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#d9894a"/><stop offset="1" stop-color="#94501f"/>
        </linearGradient>
      </defs>
      <path d="M24 13v16M12.5 21.5h23M24 28.5l-6.5 9M24 28.5l6.5 9" stroke="url(#${p}gb)" stroke-width="8.5" stroke-linecap="round" fill="none"/>
      <ellipse cx="24" cy="25" rx="7" ry="9" fill="url(#${p}gb)"/>
      <circle cx="24" cy="11" r="7.3" fill="url(#${p}gb)"/>
      <g stroke="#fff" stroke-width="1.1" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M11.5 19.6l1.2 1.9 1.2-1.9 1.2 1.9 1.2-1.9"/>
        <path d="M31.7 19.6l1.2 1.9 1.2-1.9 1.2 1.9 1.2-1.9"/>
        <path d="M14.8 35.3l1.6.8.3-1.8 1.6.8.3-1.8"/>
        <path d="M33.2 35.3l-1.6.8-.3-1.8-1.6.8-.3-1.8"/>
        <path d="M21.2 13.8c1.6 1.7 4 1.7 5.6 0"/>
      </g>
      <circle cx="21.5" cy="9.9" r="1.15" fill="#3a1f0e"/><circle cx="26.5" cy="9.9" r="1.15" fill="#3a1f0e"/>
      <circle cx="19" cy="13" r="1.3" fill="#ff8fa3" opacity=".7"/><circle cx="29" cy="13" r="1.3" fill="#ff8fa3" opacity=".7"/>
      <circle cx="24" cy="21.5" r="1.5" fill="#e63946"/><circle cx="24" cy="26" r="1.5" fill="#2d8a57"/><circle cx="24" cy="30.5" r="1.5" fill="#e63946"/>
      <ellipse cx="20.5" cy="7.6" rx="2.6" ry="1.3" fill="#fff" opacity=".25" transform="rotate(-25 20.5 7.6)"/>`,
  },
  mitten: {
    label: 'knitted mitten',
    top: 5.5,
    draw: (p) => `
      <defs>
        <linearGradient id="${p}mt" x1="10" y1="6" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#f25c67"/><stop offset=".55" stop-color="#d62839"/><stop offset="1" stop-color="#94141f"/>
        </linearGradient>
        <linearGradient id="${p}cf" x1="0" y1="35" x2="0" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e6dccb"/>
        </linearGradient>
      </defs>
      <path d="M14.5 38V19.5C14.5 11 19 6 25 6s10 4.6 10 11.8v7.6c2.2-2.6 5.6-2.4 6.2.6.6 2.8-2.6 7.1-6.2 9.4V38z" fill="url(#${p}mt)"/>
      <g fill="#fff" opacity=".92">
        <path d="M21.6 21.2c-1.2-1.2-.3-3 1.2-2.2.5.3.7.6.7.6s.2-.3.7-.6c1.5-.8 2.4 1 1.2 2.2l-1.9 1.8z"/>
        <circle cx="17.5" cy="14.5" r=".9"/><circle cx="21.5" cy="12" r=".9"/><circle cx="26" cy="11.5" r=".9"/><circle cx="30.5" cy="13.5" r=".9"/>
        <circle cx="17.8" cy="27.5" r=".9"/><circle cx="22.2" cy="28.5" r=".9"/><circle cx="26.6" cy="28.5" r=".9"/><circle cx="31" cy="27.5" r=".9"/>
      </g>
      <rect x="12.5" y="35" width="25" height="9" rx="3.2" fill="url(#${p}cf)"/>
      <path d="M16.5 36.5v6M20.3 36.5v6M24.1 36.5v6M27.9 36.5v6M31.7 36.5v6" stroke="#d8ccb6" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M18 10.5c1.5-2.2 3.8-3.2 6-3.1" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".5"/>`,
  },
};

/** Topmost y (viewBox units) of a charm's art, for attaching the chain. */
export function charmArtTop(kind: CharmKind): number {
  return ART[kind].top;
}

export function charmLabel(kind: CharmKind): string {
  return ART[kind].label;
}

/** Filter giving the art an outline: gold metal rim (hang) or white die-cut border + shadow. */
function outlineFilter(id: string, style: CharmStyle): string {
  if (style === 'hang') {
    return `<filter id="${id}" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">
      <feMorphology in="SourceAlpha" operator="dilate" radius="2.4" result="o"/>
      <feFlood flood-color="#9a6a12"/><feComposite in2="o" operator="in" result="dark"/>
      <feMorphology in="SourceAlpha" operator="dilate" radius="1.5" result="i"/>
      <feFlood flood-color="#f6d47a"/><feComposite in2="i" operator="in"/>
      <feOffset dx="-.35" dy="-.45" result="light"/>
      <feMerge><feMergeNode in="dark"/><feMergeNode in="light"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>`;
  }
  return `<filter id="${id}" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">
      <feMorphology in="SourceAlpha" operator="dilate" radius="2.6" result="o"/>
      <feGaussianBlur in="o" stdDeviation="1.2"/><feOffset dy="1.3"/>
      <feComponentTransfer result="shadow"><feFuncA type="linear" slope=".38"/></feComponentTransfer>
      <feFlood flood-color="#fffdf8"/><feComposite in2="o" operator="in" result="white"/>
      <feMerge><feMergeNode in="shadow"/><feMergeNode in="white"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>`;
}

/** The pendant / sticker art as a standalone SVG string. `uid` must be unique in the document. */
export function charmArtSvg(kind: CharmKind, style: CharmStyle, uid: string): string {
  const p = `${uid}-`;
  const fid = `${p}rim`;
  return `<svg class="charm__art" viewBox="0 0 48 48" overflow="visible" aria-hidden="true" focusable="false"><defs>${outlineFilter(fid, style)}</defs><g filter="url(#${fid})">${ART[kind].draw(p)}</g></svg>`;
}

/** Gold split ring + short chain (keychain hardware), 20×22 viewBox, ring centre at (10, 6). */
export function keychainHardwareSvg(uid: string): string {
  const g = `${uid}-gold`;
  return `<svg class="charm__chain" viewBox="0 0 20 22" overflow="visible" aria-hidden="true" focusable="false">
    <defs><linearGradient id="${g}" x1="0" y1="0" x2="20" y2="20" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#fff1b8"/><stop offset=".45" stop-color="#ffd166"/><stop offset="1" stop-color="#b47710"/>
    </linearGradient></defs>
    <circle cx="10" cy="6" r="4.7" fill="none" stroke="#8a5a0c" stroke-width="2.5"/>
    <circle cx="10" cy="6" r="4.7" fill="none" stroke="url(#${g})" stroke-width="1.7"/>
    <path d="M6.2 8.6a4 4 0 0 0 7.2-.6" fill="none" stroke="#fff6d2" stroke-width=".6" opacity=".9"/>
    <ellipse cx="10" cy="13.2" rx="1.9" ry="3.1" fill="none" stroke="#8a5a0c" stroke-width="1.8"/>
    <ellipse cx="10" cy="13.2" rx="1.9" ry="3.1" fill="none" stroke="url(#${g})" stroke-width="1.1"/>
    <rect x="9.25" y="15.8" width="1.5" height="3.4" rx=".75" fill="url(#${g})" stroke="#8a5a0c" stroke-width=".35"/>
    <circle cx="10" cy="20.2" r="1.8" fill="none" stroke="#8a5a0c" stroke-width="1.6"/>
    <circle cx="10" cy="20.2" r="1.8" fill="none" stroke="url(#${g})" stroke-width="1"/>
  </svg>`;
}
