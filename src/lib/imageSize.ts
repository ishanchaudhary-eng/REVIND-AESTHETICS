/**
 * Build-time intrinsic size lookup for images served from `public/`.
 *
 * Every file under `public/images/` is measured with sharp once, when this
 * module is first loaded, so lookups are synchronous (Markdoc rendering is
 * synchronous). A path that was not in the cache (e.g. an image uploaded
 * through Keystatic while the dev server is running) returns `undefined` on
 * that render and is measured in the background for the next one.
 */
import { readdir } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import sharp from 'sharp';

export interface ImageSize {
  width: number;
  height: number;
}

const PUBLIC_DIR = resolve(process.cwd(), 'public');
const PREFILL_DIR = join(PUBLIC_DIR, 'images');
const RASTER = /\.(?:webp|png|jpe?g|gif|avif|tiff?)$/i;

const cache = new Map<string, ImageSize | null>();
const pending = new Set<string>();

/** `/images/a b.webp?v=1#x` -> absolute file path inside public/, or undefined. */
function toFile(src: string): string | undefined {
  if (!src.startsWith('/') || src.startsWith('//')) return undefined;
  let path = src.split(/[?#]/, 1)[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    return undefined;
  }
  if (!RASTER.test(path)) return undefined;
  const file = resolve(PUBLIC_DIR, `.${path}`);
  return file.startsWith(PUBLIC_DIR + sep) ? file : undefined;
}

async function measure(file: string): Promise<ImageSize | null> {
  try {
    const { width, height, orientation } = await sharp(file).metadata();
    if (!width || !height) return null;
    // EXIF orientations 5-8 rotate by 90deg: the browser swaps the axes.
    return orientation && orientation >= 5 ? { width: height, height: width } : { width, height };
  } catch {
    return null;
  }
}

async function walk(dir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const nested = await Promise.all(
    entries.map((e) => (e.isDirectory() ? walk(join(dir, e.name)) : Promise.resolve(RASTER.test(e.name) ? [join(dir, e.name)] : []))),
  );
  return nested.flat();
}

const keyOf = (file: string) => relative(PUBLIC_DIR, file).split(sep).join('/');

await Promise.all(
  (await walk(PREFILL_DIR)).map(async (file) => {
    cache.set(keyOf(file), await measure(file));
  }),
);

/** Intrinsic `{ width, height }` of a public image path such as `/images/x.webp`. */
export function imageSize(src: string | null | undefined): ImageSize | undefined {
  if (!src) return undefined;
  const file = toFile(src.trim());
  if (!file) return undefined;
  const key = keyOf(file);
  if (cache.has(key)) return cache.get(key) ?? undefined;
  if (!pending.has(key)) {
    pending.add(key);
    measure(file).then((size) => {
      cache.set(key, size);
      pending.delete(key);
    });
    console.warn(`[imageSize] ${src} was not measured at startup; width/height omitted for this render`);
  }
  return undefined;
}

const IMG_TAG = /<img\b[^>]*>/gi;
const attr = (tag: string, name: string) =>
  tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));

/**
 * Add intrinsic width/height attributes to every `<img>` in an HTML string
 * that points at a measurable public image and does not already set either.
 */
export function withImageDimensions(html: string): string {
  return html.replace(IMG_TAG, (tag) => {
    if (attr(tag, 'width') || attr(tag, 'height')) return tag;
    const m = attr(tag, 'src');
    const src = m ? (m[1] ?? m[2] ?? m[3]).replace(/&amp;/g, '&') : undefined;
    const size = imageSize(src);
    if (!size) return tag;
    const end = tag.endsWith('/>') ? tag.length - 2 : tag.length - 1;
    const head = tag.slice(0, end).replace(/\s+$/, '');
    return `${head} width="${size.width}" height="${size.height}"${tag.slice(end)}`;
  });
}
