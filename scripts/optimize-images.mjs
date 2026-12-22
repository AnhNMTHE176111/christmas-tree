// Resize every image under public/images/** to ≤ 1024 px on the long edge and re-encode as WebP
// (quality 80), writing <name>.webp next to the source and removing non-WebP originals (plan 02).
// Usage: npm run assets:optimize
import { readdir, rm, stat, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import sharp from 'sharp';

const ROOT = new URL('../public/images/', import.meta.url);
const MAX_EDGE = 1024;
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
for await (const file of walk(ROOT.pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const before = (await stat(file)).size;
  const out = file.replace(/\.[^.]+$/, '.webp');
  const buf = await sharp(file)
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  await writeFile(out, buf);
  if (out !== file) await rm(file);
  console.log(
    `${file}: ${kb(before)} -> ${kb(buf.length)}${buf.length > 200 * 1024 ? '  (WARN > 200 KB)' : ''}`,
  );
  count++;
}
console.log(`Optimized ${count} image(s).`);
