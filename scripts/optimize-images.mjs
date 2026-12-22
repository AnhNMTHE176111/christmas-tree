// Resize every image under public/images/** to ≤ 1024 px on the long edge and re-encode as WebP
// (quality 80), writing <name>.webp next to the source and removing non-WebP originals (plan 02).
// If a file is still > 200 KB, quality steps down (min 50) until it fits the budget.
// WebP files that already fit (≤ 1024 px, ≤ 200 KB) are left untouched to avoid generation loss.
// Usage: npm run assets:optimize
import { readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('../public/images/', import.meta.url));
const MAX_EDGE = 1024;
const MAX_BYTES = 200 * 1024;
const EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif']);

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(p);
    else if (EXTS.has(extname(entry.name).toLowerCase())) yield p;
  }
}

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
let count = 0;
for await (const file of walk(ROOT)) {
  const before = (await stat(file)).size;
  const out = file.replace(/\.[^.]+$/, '.webp');
  const src = await readFile(file);
  if (out === file) {
    const meta = await sharp(src).metadata();
    if (before <= MAX_BYTES && Math.max(meta.width ?? 0, meta.height ?? 0) <= MAX_EDGE) {
      console.log(`${file}: ok (${kb(before)})`);
      continue;
    }
  }
  let quality = 80;
  let buf;
  for (;;) {
    buf = await sharp(src)
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality })
      .toBuffer();
    if (buf.length <= MAX_BYTES || quality <= 50) break;
    quality -= 6;
  }
  await writeFile(out, buf);
  if (out !== file) await rm(file);
  console.log(
    `${file}: ${kb(before)} -> ${kb(buf.length)} (q${quality})${buf.length > MAX_BYTES ? '  (WARN > 200 KB)' : ''}`,
  );
  count++;
}
console.log(`Optimized ${count} image(s).`);
