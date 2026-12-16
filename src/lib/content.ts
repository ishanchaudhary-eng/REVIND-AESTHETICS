import { getCollection, type CollectionEntry } from 'astro:content';
import { SITE } from '../data/site';
import { rewriteHref, withSlash } from './urls';

export type Treatment = CollectionEntry<'treatments'>;
export type Collection = CollectionEntry<'collections'>;
export type Post = CollectionEntry<'posts'>;
export type Guide = CollectionEntry<'guides'>;

/** Static pages that own a top-level slug; dynamic entries may not reuse them. */
export const RESERVED_SLUGS = [
  'index',
  'treatments',
  'blog',
  'about',
  'approach',
  'international',
  'contact',
  'privacy',
  'editorial-policy',
  '404',
  'visual-system',
  'rss.xml',
  'keystatic',
  'api',
] as const;

const BRAND = SITE.name;

/** Append the brand suffix unless the text already ends with it. */
export function brandTitle(text: string): string {
  return text.trim().endsWith(BRAND) ? text.trim() : `${text.trim()} | ${BRAND}`;
}

/** Strip a trailing ` | REVIND Aesthetics` from an SEO title (for JSON-LD names). */
export function stripBrand(text: string): string {
  return text.replace(new RegExp(`\\s*\\|\\s*${BRAND}\\s*$`), '').trim();
}

const nonEmpty = (s: string | null | undefined): s is string => typeof s === 'string' && s.trim() !== '';

export const getTreatments = async () =>
  (await getCollection('treatments')).filter((e) => !e.data.draft);
export const getCollections = async () => getCollection('collections');
export const getGuides = async () => (await getCollection('guides')).filter((e) => !e.data.draft);

/** Published posts, newest first. */
export async function getPosts(): Promise<Post[]> {
  const posts = (await getCollection('posts')).filter((e) => !e.data.draft);
  return posts.sort(
    (a, b) => b.data.publishedDate.getTime() - a.data.publishedDate.getTime() || a.id.localeCompare(b.id),
  );
}

export type TopLevel =
  | { kind: 'treatment'; entry: Treatment }
  | { kind: 'collection'; entry: Collection }
  | { kind: 'guide'; entry: Guide };

/**
 * Every entry served from the top-level `[slug]` route. Throws (failing the
 * build) on duplicate slugs across collections or collisions with static pages.
 */
export async function getTopLevelEntries(): Promise<TopLevel[]> {
  const all: TopLevel[] = [
    ...(await getTreatments()).map((entry) => ({ kind: 'treatment' as const, entry })),
    ...(await getCollections()).map((entry) => ({ kind: 'collection' as const, entry })),
    ...(await getGuides()).map((entry) => ({ kind: 'guide' as const, entry })),
  ];
  const seen = new Map<string, string>();
  const problems: string[] = [];
  for (const item of all) {
    const slug = item.entry.id;
    const where = `${item.entry.collection}/${slug}`;
    if ((RESERVED_SLUGS as readonly string[]).includes(slug)) {
      problems.push(`"${where}" collides with the static page /${slug}/`);
    }
    const prev = seen.get(slug);
    if (prev) problems.push(`"${where}" duplicates "${prev}" (both would be served at /${slug}/)`);
    else seen.set(slug, where);
  }
  if (problems.length) {
    throw new Error(`[routes] Duplicate or reserved page slugs:\n  - ${problems.join('\n  - ')}\nRename one of the entries.`);
  }
  return all;
}

/** Validate blog post slugs (`page` is reserved for pagination). */
export function assertPostSlugs(posts: Post[]): void {
  const bad = posts.filter((p) => p.id === 'page' || p.id === 'rss.xml').map((p) => p.id);
  if (bad.length) throw new Error(`[routes] Reserved blog post slug(s): ${bad.join(', ')}`);
}

/** Collection index-row teaser: at most ~200 characters, cut at a word with `…`. */
export function truncateTeaser(text: string, max = 199): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max).replace(/\s+\S*$/, '');
  return `${cut.replace(/[\s,;:]+$/, '')}…`;
}

/** First sentence of a paragraph (blog index card summary). */
export function firstSentence(text: string): string {
  const clean = text.trim();
  const m = clean.match(/^.+?[.!?](?=\s|$)/);
  return m ? m[0] : clean;
}

// ---------------------------------------------------------------------------
// Titles and names

export function treatmentTitles(e: Treatment) {
  const name = nonEmpty(e.data.seoTitle) ? stripBrand(e.data.seoTitle) : `${e.data.title} | Treatment guide`;
  return { title: brandTitle(name), name };
}

export function collectionTitles(e: Collection) {
  const name = nonEmpty(e.data.seoTitle)
    ? stripBrand(e.data.seoTitle)
    : `${e.data.title} treatments and consultations`;
  return { title: brandTitle(name), name };
}

export function postTitles(e: Post | Guide) {
  const name = nonEmpty(e.data.seoTitle) ? stripBrand(e.data.seoTitle) : e.data.title;
  return { title: brandTitle(name), name };
}

// ---------------------------------------------------------------------------
// Links

export const pathFor = {
  treatment: (slug: string) => `/${slug}/`,
  collection: (slug: string) => `/${slug}/`,
  guide: (slug: string) => `/${slug}/`,
  post: (slug: string) => `/blog/${slug}/`,
};

export interface LinkItem {
  label: string;
  href: string;
}

/** Site paths of every static page (src/pages/*.astro). */
const STATIC_PATHS = ['/', '/treatments/', '/blog/', '/about/', '/approach/', '/international/', '/contact/', '/privacy/', '/editorial-policy/'];

let knownPaths: Promise<Set<string>> | undefined;
/** Every published site path (static pages, treatments, collections, guides, posts). */
function getKnownPaths(): Promise<Set<string>> {
  knownPaths ??= (async () => {
    const set = new Set<string>(STATIC_PATHS);
    for (const e of await getTreatments()) set.add(pathFor.treatment(e.id));
    for (const e of await getCollections()) set.add(pathFor.collection(e.id));
    for (const e of await getGuides()) set.add(pathFor.guide(e.id));
    for (const e of await getPosts()) set.add(pathFor.post(e.id));
    return set;
  })();
  return knownPaths;
}

/**
 * Normalise editor-entered related links (`{label, href}`). Items with no
 * label or URL are skipped; internal paths that match no published page are
 * kept but reported as a build warning.
 */
export async function resolveRelated(items: { label?: string | null; href?: string | null }[]): Promise<LinkItem[]> {
  const known = await getKnownPaths();
  const out: LinkItem[] = [];
  for (const item of items) {
    if (!nonEmpty(item.label) || !nonEmpty(item.href)) {
      console.warn(`[routes] related link with no text or URL skipped: ${JSON.stringify(item)}`);
      continue;
    }
    const href = normaliseHref(item.href);
    const pathOnly = href.replace(/[?#].*$/, '');
    if (href.startsWith('/') && !href.startsWith('//') && !known.has(pathOnly)) {
      console.warn(`[routes] related link "${item.label}" points to ${href}, which is not a published page`);
    }
    out.push({ label: item.label.trim(), href });
  }
  return out;
}

/** Normalise an editor-entered link (legacy `.html`, missing slash). */
export function normaliseHref(href: string): string {
  const rewritten = rewriteHref(href.trim());
  return rewritten.startsWith('/') ? withSlash(rewritten) : rewritten;
}

/** Site path for an image field value (`images/x.webp` -> `/images/x.webp`). */
export function imagePath(src: string | null | undefined): string | undefined {
  if (!nonEmpty(src)) return undefined;
  const s = rewriteHref(src.trim());
  return /^(?:[a-z]+:|\/)/i.test(s) ? s : `/${s}`;
}
