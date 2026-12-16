// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import markdoc from '@astrojs/markdoc';
import sitemap from '@astrojs/sitemap';
import keystatic from '@keystatic/astro';

// Keystatic's admin UI and API are server routes, so they are registered for
// `astro dev` only. Production builds are pure static HTML for Hostinger.
const isDev = process.argv[2] === 'dev' || process.env.npm_lifecycle_event === 'dev';

export default defineConfig({
  site: 'https://revindaesthetics.com',
  // Keystatic's admin fetches /api/keystatic/... and navigates to /keystatic/...
  // without trailing slashes, so dev must not enforce them. Production keeps the
  // slash for canonical, directory-style URLs.
  trailingSlash: isDev ? 'ignore' : 'always',
  build: { format: 'directory' },
  // Never inline scripts/assets as data: or inline <script>: motion/site JS ships
  // as a hashed, cacheable file under /_astro/.
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: [
    markdoc(),
    sitemap(),
    ...(isDev ? [react(), keystatic()] : []),
  ],
});
