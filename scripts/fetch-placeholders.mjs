// Download placeholder images (plan 02) from Lorem Picsum and generate the jumpscare image locally.
// Writes raw JPEG/PNG files into public/images/**; run `npm run assets:optimize` afterwards to
// convert them to WebP ≤ 1024 px. TODO(owner): replace these with real photos.
// Usage: node scripts/fetch-placeholders.mjs [--force]
import { access, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('../public/images/', import.meta.url));
const force = process.argv.includes('--force');

// Must match the layouts in src/content.ts: 'side' → portrait 3:4, 'stack' → landscape 4:3.
const CARD_LAYOUTS = [
  'side',
  'stack',
  'side',
  'stack',
  'side',
  'stack',
  'side',
  'stack',
  'side',
  'stack',
];

const jobs = CARD_LAYOUTS.map((layout, i) => {
  const id = String(i + 1).padStart(2, '0');
  const size = layout === 'side' ? '900/1200' : '1200/900';
  return {
    out: `cards/${id}.jpg`,
    url: `https://picsum.photos/seed/xmas-card-${id}/${size}`,
    label: `card ${id}`,
    fallback: { w: layout === 'side' ? 900 : 1200, h: layout === 'side' ? 1200 : 900, hue: i * 36 },
  };
});
jobs.push(
  {
    out: 'gifts/jumpscare-after.jpg',
    url: 'https://picsum.photos/seed/kitten/900/1200',
    label: 'jumpscare-after',
    fallback: { w: 900, h: 1200, hue: 330 },
  },
  {
    out: 'gifts/jungkook.jpg',
    url: 'https://picsum.photos/seed/jungkook/900/1200',
    label: 'jungkook',
    fallback: { w: 900, h: 1200, hue: 270 },
  },
  {
    out: 'gifts/chicken-feet.jpg',
    url: 'https://picsum.photos/seed/chicken-feet/1200/900',
    label: 'chicken-feet',
    fallback: { w: 1200, h: 900, hue: 40 },
  },
);

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

/** Offline fallback: a soft two-colour gradient with a big label. */
function gradientSvg({ w, h, hue }, label) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="hsl(${hue},55%,35%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360},60%,60%)"/>
  </linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <text x="50%" y="52%" text-anchor="middle" font-family="sans-serif" font-size="${Math.round(w / 9)}" fill="rgba(255,255,255,.85)">${label}</text>
</svg>`);
}

/** Cartoon "scary" face: black background, two glowing red eyes, jagged teeth. Not a real photo. */
function jumpscareSvg() {
  const w = 900;
  const h = 1200;
  const teeth = [];
  const n = 9;
  const x0 = 210;
  const x1 = 690;
  const tw = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * tw;
    teeth.push(
      `<polygon points="${x},800 ${x + tw},800 ${x + tw / 2},${900 + (i % 2) * 30}" fill="#f4efe0"/>`,
    );
    teeth.push(
      `<polygon points="${x},1000 ${x + tw},1000 ${x + tw / 2},${905 - (i % 2) * 25}" fill="#e8e0c8"/>`,
    );
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs>
    <radialGradient id="eye" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#fff3d0"/><stop offset=".25" stop-color="#ff3b2f"/>
      <stop offset=".7" stop-color="#a50b0b"/><stop offset="1" stop-color="#a50b0b" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vig" cx="50%" cy="50%" r="70%">
      <stop offset="0" stop-color="#1a0505"/><stop offset="1" stop-color="#000"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#vig)"/>
  <ellipse cx="300" cy="470" rx="140" ry="95" fill="url(#eye)"/>
  <ellipse cx="600" cy="470" rx="140" ry="95" fill="url(#eye)"/>
  <ellipse cx="300" cy="470" rx="18" ry="60" fill="#120000"/>
  <ellipse cx="600" cy="470" rx="18" ry="60" fill="#120000"/>
  <path d="M190 790 Q450 700 710 790 L700 1010 Q450 1080 200 1010 Z" fill="#2a0000"/>
  ${teeth.join('\n  ')}
</svg>`);
}

async function download(url) {
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

await mkdir(`${ROOT}cards`, { recursive: true });
await mkdir(`${ROOT}gifts`, { recursive: true });

let offline = 0;
for (const job of jobs) {
  const out = `${ROOT}${job.out}`;
  const webp = out.replace(/\.[^.]+$/, '.webp');
  if (!force && (await exists(webp))) {
    console.log(`skip ${job.label} (exists)`);
    continue;
  }
  try {
    await writeFile(out, await download(job.url));
    console.log(`downloaded ${job.label} <- ${job.url}`);
  } catch (e) {
    offline++;
    const png = out.replace(/\.[^.]+$/, '.png');
    await sharp(gradientSvg(job.fallback, job.label)).png().toFile(png);
    console.warn(
      `WARN ${job.label}: download failed (${e.message}); generated gradient placeholder`,
    );
  }
}

const scare = `${ROOT}gifts/jumpscare.png`;
if (force || !(await exists(`${ROOT}gifts/jumpscare.webp`))) {
  await sharp(jumpscareSvg()).png().toFile(scare);
  console.log('generated jumpscare');
}
console.log(
  `Done${offline ? ` (${offline} offline fallbacks)` : ''}. Now run: npm run assets:optimize`,
);
