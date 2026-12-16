import type { APIRoute } from 'astro';

/**
 * robots.txt, generated at build time (replaces the old public/robots.txt).
 *
 * The public build allows everything and points at the sitemap. The editor app
 * (`npm run build:admin`, ADMIN_BUILD=1, served on admin.revindaesthetics.com)
 * contains a full copy of the site, so it tells every crawler to stay out.
 */
export const prerender = true;

const PUBLIC_ROBOTS = `User-agent: *
Allow: /

Sitemap: https://revindaesthetics.com/sitemap-index.xml
`;

const ADMIN_ROBOTS = `User-agent: *
Disallow: /
`;

export const GET: APIRoute = () =>
  new Response(process.env.ADMIN_BUILD === '1' ? ADMIN_ROBOTS : PUBLIC_ROBOTS, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
