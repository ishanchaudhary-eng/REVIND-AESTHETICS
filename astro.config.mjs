// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import markdoc from '@astrojs/markdoc';
import sitemap from '@astrojs/sitemap';
import keystatic from '@keystatic/astro';
import node from '@astrojs/node';
import { cp, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Three ways this config runs:
//
// - `astro dev` (npm run dev): Keystatic admin at /keystatic, local storage by
//   default (writes straight into src/content and public/images).
// - `npm run build` (public site): pure static HTML for Hostinger, no adapter,
//   no React, no Keystatic routes.
// - `npm run build:admin` (ADMIN_BUILD=1, the editor app on
//   admin.revindaesthetics.com): the same static pages are prerendered, plus
//   Keystatic's admin UI and API as server routes on the @astrojs/node
//   standalone server (`node dist/server/entry.mjs`).
const isDev = process.argv[2] === 'dev' || process.env.npm_lifecycle_event === 'dev';
const isAdmin = process.env.ADMIN_BUILD === '1';
const withKeystatic = isDev || isAdmin;

// PRE-LAUNCH SWITCH. While true, the public build (`npm run build`, what
// Hostinger deploys) ships only the coming-soon page in coming-soon/, and its
// .htaccess redirects every other URL to /. Set to false and push to launch
// the full site. Dev and the editor build always get the full site;
// `FULL_SITE=1 npm run build` builds it locally for checking.
const COMING_SOON = true;
const comingSoon = COMING_SOON && !withKeystatic && process.env.FULL_SITE !== '1';

/** Replaces the built site in dist/ with the contents of coming-soon/. */
const comingSoonOnly = () => ({
  name: 'revind:coming-soon',
  hooks: {
    /** @param {{ dir: URL }} options */
    'astro:build:done': async ({ dir }) => {
      const out = fileURLToPath(dir);
      // Files the coming-soon page loads; the fonts folder is kept whole.
      const keep = new Set(['fonts', 'images', 'favicon.ico', 'favicon.svg', 'favicon.png',
        'favicon-192.png', 'favicon-512.png', 'apple-touch-icon.png', 'site.webmanifest']);
      for (const name of await readdir(out)) {
        if (!keep.has(name)) await rm(join(out, name), { recursive: true, force: true });
      }
      for (const name of await readdir(join(out, 'images'))) {
        if (name !== 'revind-signature.png') await rm(join(out, 'images', name), { recursive: true, force: true });
      }
      await cp(fileURLToPath(new URL('./coming-soon/', import.meta.url)), out, { recursive: true });
    },
  },
});

export default defineConfig({
  site: 'https://revindaesthetics.com',
  // Keystatic's admin fetches /api/keystatic/... and navigates to /keystatic/...
  // without trailing slashes, so dev and the admin app must not enforce them.
  // The public build keeps the slash for canonical, directory-style URLs.
  trailingSlash: withKeystatic ? 'ignore' : 'always',
  build: { format: 'directory' },
  // Only the admin build gets an adapter: every page stays prerendered (the
  // default for `output: 'static'`); Keystatic injects its two routes with
  // `prerender: false`, so they are the only server-rendered ones.
  ...(isAdmin
    ? {
        adapter: node({ mode: 'standalone' }),
        // Listen on all interfaces unless HOST is set at runtime; PORT is read
        // from the environment by the standalone server (default 8080).
        server: { host: true },
        // Astro only trusts the Host / X-Forwarded-* headers for these hosts;
        // otherwise request URLs fall back to http://localhost:<port> and the
        // GitHub OAuth redirect_uri Keystatic builds from them would be wrong.
        // ADMIN_HOSTNAME (build time) overrides the production host name.
        security: {
          allowedDomains: [
            { hostname: process.env.ADMIN_HOSTNAME || 'admin.revindaesthetics.com' },
            { hostname: 'localhost' },
            { hostname: '127.0.0.1' },
          ],
        },
      }
    : {}),
  // Never inline scripts/assets as data: or inline <script>: motion/site JS ships
  // as a hashed, cacheable file under /_astro/.
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: [
    markdoc(),
    // The admin host must not advertise a sitemap (its robots.txt disallows all).
    // Nor does the coming-soon build (it has no pages to list).
    ...(isAdmin || comingSoon ? [] : [sitemap()]),
    ...(withKeystatic ? [react(), keystatic()] : []),
    ...(comingSoon ? [comingSoonOnly()] : []),
  ],
});
