/** Blog articles that live under /blog/<slug>/ instead of at the top level. */
const BLOG_SLUGS = new Set([
  'comparing-hair-transplant-clinics-from-canada',
  'brown-acne-marks-or-indented-scars',
  'chemical-peel-before-punjab-wedding',
]);

/**
 * Rewrite a legacy relative link or asset path from the static site to the
 * clean-URL form: `foo.html#x` -> `/foo/#x`, `./` -> `/`,
 * `images/x.webp` -> `/images/x.webp`. Absolute, external, mailto/tel and
 * fragment-only URLs are returned unchanged.
 */
export function rewriteHref(href: string): string {
  if (!href) return href;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) return href;
  if (href === './' || href === '.' || href === 'index.html' || href === './index.html') return '/';
  const m = href.match(/^(?:\.\/)?([^?#]*?)\.html((?:[?#].*)?)$/i);
  if (m) {
    const slug = m[1].replace(/^\/+/, '');
    if (slug === 'index' || slug === '') return `/${m[2]}`;
    const base = BLOG_SLUGS.has(slug) ? `/blog/${slug}/` : `/${slug}/`;
    return base + m[2];
  }
  if (/^(?:\.\/)?(?:images|fonts)\//.test(href)) return '/' + href.replace(/^\.\//, '');
  return href;
}

/** Ensure a site path ends with a trailing slash (before any fragment/query). */
export function withSlash(path: string): string {
  const m = path.match(/^([^?#]*)(.*)$/);
  if (!m) return path;
  const [, p, rest] = m;
  if (p === '' || p.endsWith('/') || /\.[a-z0-9]+$/i.test(p)) return path;
  return `${p}/${rest}`;
}
