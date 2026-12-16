# REVIND Aesthetics website

Static website for REVIND Aesthetics (Sector 89, Mohali) at
<https://revindaesthetics.com>, built with [Astro](https://astro.build) and
edited through [Keystatic](https://keystatic.com).

- **Output:** plain static HTML/CSS/JS in `dist/`, one folder per page with
  clean trailing-slash URLs (`/scalp-hair-transplant/`, `/blog/<slug>/`).
- **Hosting:** Hostinger shared hosting (`public_html`), deployed automatically
  by GitHub Actions on every push to `main`.
- **Editing:** Keystatic runs only on your computer during `npm run dev`. There
  is no admin panel on the live site, no database and no login to manage.

## Requirements

- Node.js 22 (`>=22.23.4`, see `engines` in `package.json`)
- npm (ships with Node)

```sh
npm install
```

## Commands

| Command           | What it does                                                    |
| :---------------- | :-------------------------------------------------------------- |
| `npm run dev`     | Local dev server at <http://localhost:4321> plus Keystatic at `/keystatic` |
| `npm run build`   | Production build into `dist/` (static HTML, sitemap, RSS)       |
| `npm run preview` | Serve the built `dist/` locally to check it before pushing      |
| `npm run check`   | Type-check `.astro` and TypeScript files (`astro check`)        |
| `npm run astro …` | Any other Astro CLI command                                     |

## Editing content with Keystatic

1. Run `npm run dev`.
2. Open <http://localhost:4321/keystatic>.
3. Edit an entry, or create a new one, and press **Save**. Keystatic uses
   **local storage**: it writes the change straight into the files under
   `src/content/` and uploads images into `public/images/`.
4. Check the page at <http://localhost:4321/>.
5. Commit and push to `main`:

   ```sh
   git add -A
   git commit -m "Update scalp hair transplant guide"
   git push
   ```

   GitHub Actions rebuilds the site and uploads it to Hostinger in a few
   minutes (see the **Actions** tab for progress).

You can also edit the `.mdoc` files directly in a text editor; Keystatic is
just a friendlier form on top of the same files.

### Adding a blog post

1. `npm run dev`, open `/keystatic`, choose **Blog posts > Create**.
2. Fill in the title (this also sets the URL slug), meta description (160
   characters max), kicker, intro, hero image and alt text, category,
   **Published** date and author. Set **Last updated** when you revise it later.
3. Write the article in **Content**. Each `## Heading` starts a new section.
   To open a section with a photograph, put the image on its own line directly
   above the heading.
4. Add FAQs and related treatment guides if useful.
5. Leave **Draft** ticked while you work; untick it to publish.
6. Save, check `/blog/<slug>/` locally, then commit and push.

The post appears on `/blog/`, in the RSS feed and in the sitemap
automatically.

## Content model

Content lives in `src/content/<collection>/<slug>.mdoc` (YAML frontmatter plus
a Markdoc body). The schema is defined twice and must stay in sync:
`keystatic.config.ts` (editing UI) and `src/content.config.ts` (build-time
validation).

| Collection    | URL                 | What it holds                                                                 |
| :------------ | :------------------ | :---------------------------------------------------------------------------- |
| `treatments`  | `/<slug>/`          | Treatment guides: hero, practical notes, H2 body sections, FAQs, parent collection |
| `collections` | `/<slug>/`          | Concern hubs (hair restoration, skin quality and scars, …): hero, decision table, notes, FAQs |
| `posts`       | `/blog/<slug>/`     | Journal articles: category, published/updated dates, author, related guides, FAQs |
| `guides`      | `/<slug>/`          | Long-form guides (costs, Canada/Dubai to Mohali, wedding skin planning)       |

Common fields: `title` (H1), optional `seoTitle`, `description` (meta
description), optional `ogImage`, `kicker`, `intro`, `heroImage`, `heroAlt`,
`faqs`. Entries marked `draft` are not built.

Pages that are not content entries (home, about, approach, contact,
international, treatments index, privacy, editorial policy, 404) are Astro
files in `src/pages/`.

## Project structure

```text
public/              images, fonts, favicons, robots.txt, .htaccess (copied as-is)
src/
  components/        Header, Footer, Faq, Breadcrumb, VideoInvite, … (shared markup)
  content/           Markdoc content edited by Keystatic
  data/site.ts       site URL, clinic name, phone, address
  layouts/           BaseLayout (head, SEO, JSON-LD), ArticleLayout, CollectionLayout
  lib/               content helpers and Markdoc rendering
  pages/             routes
  scripts/           motion.js, site.js (bundled by Astro)
  styles/            the four original stylesheets
.github/workflows/   deploy.yml (build + FTP upload)
```

SEO is handled centrally by `src/layouts/BaseLayout.astro`: title,
description, canonical URL, Open Graph and Twitter tags, and a schema.org
`@graph` (WebSite, MedicalClinic, the page, BreadcrumbList, plus BlogPosting
and the doctor's Person node where relevant). The sitemap
(`/sitemap-index.xml`) and RSS feed are generated at build time.

## Deployment

`.github/workflows/deploy.yml` runs on every push to `main` (and manually from
the Actions tab): `npm ci`, `npm run build`, then uploads `dist/` to Hostinger
with [FTP-Deploy-Action](https://github.com/SamKirkland/FTP-Deploy-Action).
Only changed files are uploaded.

**One-time setup** in GitHub (*Settings > Secrets and variables > Actions*):

| Name             | Type              | Value                                                                       |
| :--------------- | :---------------- | :-------------------------------------------------------------------------- |
| `FTP_SERVER`     | secret            | FTP host from hPanel > Files > FTP Accounts                                 |
| `FTP_USERNAME`   | secret            | FTP user name                                                               |
| `FTP_PASSWORD`   | secret            | FTP password                                                                |
| `FTP_SERVER_DIR` | secret or variable | Optional. Remote folder ending in `/`; defaults to `public_html/`. Use `./` if the FTP account already opens inside `public_html`. |
| `FTP_PROTOCOL`   | variable          | Optional. `ftp` (default) or `ftps`.                                        |

`public/.htaccess` is deployed with the site. It forces HTTPS, redirects
`www.` to the bare domain, adds the trailing slash (`/costs` to `/costs/`),
301-redirects the old `.html` addresses (including the three journal articles
that moved under `/blog/`), serves `/404.html` for missing pages, enables
gzip/Brotli, sets cache headers (one year for `/_astro/`, `/fonts/`,
`/images/`; five minutes for HTML) and basic security headers.

Because images and fonts are cached for a year, give a replaced image a **new
file name** rather than overwriting the old one.
