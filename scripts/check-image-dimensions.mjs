#!/usr/bin/env node
/**
 * Asserts that every <img> in the built site that points at a local file
 * under /images/ carries width and height attributes equal to the file's
 * intrinsic pixel size (read with sharp).
 *
 *   node scripts/check-image-dimensions.mjs [distDir]
 *
 * Exits 1 when any image is missing attributes or has wrong values.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import sharp from 'sharp';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = resolve(process.argv[2] ?? join(root, 'dist'));
const publicDir = join(root, 'public');

async function* htmlFiles(dir) {
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) yield* htmlFiles(p);
    else if (ent.name.endsWith('.html')) yield p;
  }
}

const sizes = new Map();
async function sizeOf(src) {
  if (!sizes.has(src)) {
    const file = join(publicDir, decodeURIComponent(src.split(/[?#]/)[0]));
    sizes.set(src, sharp(file).metadata().then((m) => ({ width: m.width, height: m.height }), () => undefined));
  }
  return sizes.get(src);
}

let pages = 0;
let total = 0;
const missing = [];
const wrong = [];
const unreadable = [];

for await (const file of htmlFiles(dist)) {
  pages++;
  const $ = cheerio.load(await readFile(file, 'utf8'));
  for (const el of $('img[src^="/images/"]').toArray()) {
    total++;
    const src = $(el).attr('src');
    const rel = file.slice(dist.length + 1).replace(/\\/g, '/');
    const w = $(el).attr('width');
    const h = $(el).attr('height');
    const real = await sizeOf(src);
    if (!real) unreadable.push(`${rel}: ${src}`);
    else if (w == null || h == null) missing.push(`${rel}: ${src}`);
    else if (Number(w) !== real.width || Number(h) !== real.height) {
      wrong.push(`${rel}: ${src} has ${w}x${h}, file is ${real.width}x${real.height}`);
    }
  }
}

console.log(`${pages} HTML pages, ${total} <img src="/images/..."> tags`);
console.log(`missing width/height: ${missing.length}`);
console.log(`wrong width/height:   ${wrong.length}`);
console.log(`unreadable files:     ${unreadable.length}`);
for (const [label, list] of [['MISSING', missing], ['WRONG', wrong], ['UNREADABLE', unreadable]]) {
  for (const line of list.slice(0, 50)) console.log(`  ${label} ${line}`);
  if (list.length > 50) console.log(`  ... and ${list.length - 50} more ${label}`);
}
process.exit(missing.length || wrong.length || unreadable.length ? 1 : 0);
