# REVIND Aesthetics website

Static website for REVIND Aesthetics (Sector 89, Mohali) at
<https://revindaesthetics.com>, built with [Astro](https://astro.build) and
edited through [Keystatic](https://keystatic.com).

- **Output:** plain static HTML/CSS/JS in `dist/`, one folder per page with
  clean trailing-slash URLs (`/scalp-hair-transplant/`, `/blog/<slug>/`).
- **Hosting:** Hostinger. The public site is rebuilt and redeployed by
  Hostinger's Git deployment on every push to `main` (see
  [Public site deploy](#public-site-deploy-static-hostinger-git-deploy)).
- **Editing:** in the browser at <https://admin.revindaesthetics.com/keystatic>
  (a separate small Node.js app on Hostinger, sign in with GitHub). Every Save
  is a commit to `main`, which redeploys the public site. You can still edit
  on your own computer with `npm run dev`. The public site itself has no admin
  panel, no database and no login.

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
| `npm run build`   | Public site build into `dist/` (static HTML, sitemap, RSS, robots.txt). No adapter, no Keystatic |
| `npm run build:admin` | Editor app build (`ADMIN_BUILD=1`, Keystatic in GitHub mode): prerendered pages in `dist/client/` plus a Node server in `dist/server/` |
| `npm run start:admin` | Run the built editor app: `node dist/server/entry.mjs` (reads `PORT`, `HOST`) |
| `npm run preview` | Serve the built `dist/` locally to check it before pushing      |
| `npm run check`   | Type-check `.astro` and TypeScript files (`astro check`)        |
| `npm run astro …` | Any other Astro CLI command                                     |

## Editing content with Keystatic

### In the browser (normal way)

1. Open <https://admin.revindaesthetics.com/keystatic> and press
   **Sign in with GitHub** (your GitHub account must be a collaborator with
   write access on the repository, see
   [Who can edit](#who-can-edit-collaborators)).
2. Edit an entry, or create one, and press **Save**. Keystatic commits the
   change (and any uploaded image, into `public/images/`) straight to `main`
   on GitHub, under your GitHub name.
3. Hostinger notices the push, runs `npm run build` and publishes the new
   version, usually within a few minutes. See
   [How an edit reaches the live site](#how-an-edit-reaches-the-live-site).

### On your own computer (fallback, or for bigger changes)

1. Run `npm run dev`.
2. Open <http://localhost:4321/keystatic>.
3. Edit an entry, or create a new one, and press **Save**. Keystatic uses
   **local storage** in dev: it writes the change straight into the files
   under `src/content/` and uploads images into `public/images/`.
4. Check the page at <http://localhost:4321/>.
5. Pull first if anyone edited in the browser meanwhile, then commit and push
   to `main`:

   ```sh
   git pull --rebase
   git add -A
   git commit -m "Update scalp hair transplant guide"
   git push
   ```

   The push redeploys the public site exactly like a browser edit does.

You can also edit the `.mdoc` files directly in a text editor (or in GitHub's
web editor); Keystatic is just a friendlier form on top of the same files.

### Adding a blog post

1. Open `/keystatic` (online editor or `npm run dev`), choose
   **Blog posts > Create**.
2. Fill in the title (this also sets the URL slug), meta description (160
   characters max), kicker, intro, hero image and alt text, category,
   **Published** date and author. Set **Last updated** when you revise it later.
3. Write the article in **Content**. Each `## Heading` starts a new section.
   To open a section with a photograph, put the image on its own line directly
   above the heading.
4. Add FAQs and related treatment guides if useful.
5. Leave **Draft** ticked while you work; untick it to publish.
6. Save. In the online editor that publishes it; locally, check
   `/blog/<slug>/` and then commit and push.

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
public/              images, fonts, favicons, .htaccess (copied as-is)
src/
  components/        Header, Footer, Faq, Breadcrumb, VideoInvite, … (shared markup)
  content/           Markdoc content edited by Keystatic
  data/site.ts       site URL, clinic name, phone, address
  layouts/           BaseLayout (head, SEO, JSON-LD), ArticleLayout, CollectionLayout
  lib/               content helpers and Markdoc rendering
  pages/             routes (robots.txt.ts writes robots.txt at build time)
  scripts/           motion.js, site.js (bundled by Astro)
  styles/            the four original stylesheets
astro.config.mjs     build modes: dev, public (static) and admin (ADMIN_BUILD=1)
keystatic.config.ts  editing UI schema + storage (local in dev, GitHub in the editor app)
.env.example         names of the editor app's environment variables (no secrets)
.github/workflows/   deploy.yml (optional manual FTP upload)
```

SEO is handled centrally by `src/layouts/BaseLayout.astro`: title,
description, canonical URL, Open Graph and Twitter tags, and a schema.org
`@graph` (WebSite, MedicalClinic, the page, BreadcrumbList, plus BlogPosting
and the doctor's Person node where relevant). The sitemap
(`/sitemap-index.xml`) and RSS feed are generated at build time.

## Deployment

There are two separate Hostinger deployments from the same repository and
branch (`main`):

| What | Host | Build | Runs as |
| :--- | :--- | :---- | :------ |
| Public site | `revindaesthetics.com` | `npm run build` | static files (`dist/`) |
| Editor app | `admin.revindaesthetics.com` | `npm run build:admin` | Node.js server (`dist/server/entry.mjs`) |

The build mode is chosen by `ADMIN_BUILD` in `astro.config.mjs`. The public
build has no adapter, no React and no Keystatic code at all. The admin build
adds `@astrojs/node` (standalone) plus React and Keystatic: every page is
still prerendered, and only `/keystatic/*` and `/api/keystatic/*` are
server-rendered.

### Public site deploy (static, Hostinger Git deploy)

One-time setup in hPanel (Websites > Add website > Node.js apps / Deploy from
GitHub, choosing `revindaesthetics.com` as the domain). Connect GitHub when
asked and give Hostinger access to `ishanchaudhary-eng/REVIND-AESTHETICS`.

| Setting | Value |
| :------ | :---- |
| Repository / branch | `ishanchaudhary-eng/REVIND-AESTHETICS`, `main` |
| Framework preset (app type) | **Astro** (static output) |
| Node.js version | **22.x** |
| Root directory | `/` (the repository root, where `package.json` is) |
| Package manager | npm |
| Build command | `npm run build` |
| Output directory | `dist` |
| Entry file | none (static site) |
| Environment variables | none |
| Automatic deployment | on, for pushes to `main` |

Every push to `main` (a browser edit in Keystatic, or your own `git push`)
then installs dependencies, runs `npm run build` and publishes `dist/`.
If the build fails (for example an entry with an invalid field) the previous
version stays live; the error is in hPanel's deployment/build log.

`dist/.htaccess` (from `public/.htaccess`) must end up in the site root:
after the first deploy, open <https://revindaesthetics.com/costs> and check it
redirects to `/costs/`. If Hostinger kept an older root `.htaccess`, replace
it with the one from `public/`.

### Editor deploy (Node.js app on admin.revindaesthetics.com)

1. Create the subdomain `admin.revindaesthetics.com` and add it as a second
   **Node.js app** from the same GitHub repository:

   | Setting | Value |
   | :------ | :---- |
   | Repository / branch | `ishanchaudhary-eng/REVIND-AESTHETICS`, `main` |
   | Framework preset (app type) | **Express / Other Node.js server** (not the static Astro preset) |
   | Node.js version | **22.x** |
   | Root directory | `/` |
   | Package manager | npm |
   | Build command | `npm run build:admin` |
   | Output directory | `dist` (if asked) |
   | Entry file | `dist/server/entry.mjs` (same as `npm run start:admin`) |

   The server needs `node_modules` at runtime (Hostinger keeps the installed
   dependencies), listens on `PORT` (set by Hostinger; 8080 otherwise) and on
   `HOST` (default `0.0.0.0`).

2. Environment variables for the editor app (hPanel > the app > Environment
   variables). Names are listed in `.env.example`; values come from the
   GitHub App below. Never commit them.

   | Name | When it is read | Value |
   | :--- | :-------------- | :---- |
   | `KEYSTATIC_GITHUB_CLIENT_ID` | runtime | GitHub App client ID |
   | `KEYSTATIC_GITHUB_CLIENT_SECRET` | runtime | GitHub App client secret |
   | `KEYSTATIC_SECRET` | runtime | random string, 32+ characters (`node -e "console.log(require('crypto').randomBytes(40).toString('hex'))"`) |
   | `PUBLIC_KEYSTATIC_GITHUB_APP_SLUG` | **build** | the app's URL name, from `https://github.com/apps/<slug>` |
   | `NODE_ENV` | runtime | `production` (makes the login cookies `Secure`) |
   | `ADMIN_HOSTNAME` | build, optional | only if the editor moves to another host name |

   `PUBLIC_KEYSTATIC_STORAGE=github` is set by the `build:admin` script
   itself. `PUBLIC_*` values are baked in at build time, so redeploy the app
   after changing them. Without the three runtime secrets `/keystatic` still
   opens, but sign-in and `/api/keystatic/*` return an error.

3. The editor app does not need to rebuild on every content commit (Keystatic
   reads content live from GitHub). Turn automatic deployment off for it, or
   leave it on if a rebuild per edit is acceptable; redeploy it after code or
   `keystatic.config.ts` changes.

`robots.txt` on the editor host is `Disallow: /` (generated by
`src/pages/robots.txt.ts` when `ADMIN_BUILD=1`), the admin build has no
sitemap, and every page's canonical URL still points to
`https://revindaesthetics.com`, so the copy of the site there is not indexed.
Astro only trusts the `Host` / `X-Forwarded-*` headers for
`admin.revindaesthetics.com`, `localhost` and `127.0.0.1`
(`security.allowedDomains`); Keystatic builds the GitHub login callback URL
from them.

### GitHub App (one time)

Keystatic signs editors in through a GitHub App owned by the repository
owner. Create it once, either way:

**A. Let Keystatic create it (easiest).**

1. On your computer, create `.env` with `PUBLIC_KEYSTATIC_STORAGE=github`
   (see `.env.example`) and run `npm run dev`.
2. Open <http://127.0.0.1:4321/keystatic>. Keystatic shows its GitHub setup
   screen. Enter `https://admin.revindaesthetics.com` as the deployed URL and
   press **Create GitHub App**. On GitHub, give it a name (e.g.
   `revind-keystatic`) and confirm.
3. GitHub sends you back; Keystatic writes `KEYSTATIC_GITHUB_CLIENT_ID`,
   `KEYSTATIC_GITHUB_CLIENT_SECRET`, `KEYSTATIC_SECRET` and
   `PUBLIC_KEYSTATIC_GITHUB_APP_SLUG` into `.env` (git-ignored).
4. Install the app on the repository when Keystatic/GitHub asks (choose
   **Only select repositories > REVIND-AESTHETICS**).
5. Copy the four values into the editor app's environment variables on
   Hostinger (and add `NODE_ENV=production`), then redeploy it.
6. Remove `PUBLIC_KEYSTATIC_STORAGE=github` from your local `.env` (or set it
   to `local`) unless you want local `npm run dev` edits to commit to GitHub
   directly too.

**B. Create it by hand** at GitHub > Settings > Developer settings >
GitHub Apps > New GitHub App:

- Homepage URL: `https://admin.revindaesthetics.com/keystatic`
- Callback URLs (add both):
  - `https://admin.revindaesthetics.com/api/keystatic/github/oauth/callback`
  - `http://127.0.0.1/api/keystatic/github/oauth/callback` (local GitHub
    mode; GitHub accepts any port on 127.0.0.1, and Keystatic moves
    `localhost` to `127.0.0.1` for this)
- Tick **Request user authorization (OAuth) during installation**; keep
  **Expire user authorization tokens** on (Keystatic uses refresh tokens).
- Webhook: untick **Active**.
- Repository permissions: **Contents: Read and write**, **Metadata:
  Read-only**, **Pull requests: Read-only**.
- Create it, then **Generate a new client secret**. Note the client ID, the
  secret and the app slug (the last part of its public URL), generate
  `KEYSTATIC_SECRET` as above, and install the app on
  `REVIND-AESTHETICS` only.

If sign-in on the live editor fails with `redirect_uri_mismatch`, Hostinger's
proxy is not passing `X-Forwarded-Proto: https`: add
`http://admin.revindaesthetics.com/api/keystatic/github/oauth/callback` as an
extra callback URL in the GitHub App.

### Who can edit (collaborators)

Keystatic lets in anyone who can sign in to the GitHub App **and** has write
access to the repository. So, for each person who edits content:

1. They need a GitHub account.
2. Add them in GitHub > the repository > Settings > Collaborators (the repo
   owner `ishanchaudhary-eng` already has access). Give **Write** access.
   They must accept the e-mail invitation.
3. They open <https://admin.revindaesthetics.com/keystatic>, press **Sign in
   with GitHub** and authorize the app the first time.

To remove someone, remove them as a collaborator.

### How an edit reaches the live site

1. The editor presses **Save** in Keystatic on `admin.revindaesthetics.com`.
2. Keystatic (running in the browser with the editor's GitHub token) commits
   the changed `src/content/...mdoc` file and any new image in
   `public/images/` directly to `main`.
3. Hostinger's Git deployment for `revindaesthetics.com` sees the push, runs
   `npm run build` and publishes `dist/` (a few minutes; images are cached for
   a year, so upload a replaced image under a new file name).

**Review workflow instead (optional).** To review changes before they go
live, protect `main` on GitHub (require a pull request) and add
`branchPrefix: 'content/'` to the `github` storage in `keystatic.config.ts`.
Editors then create a branch in Keystatic (branch picker), save there, and
open a pull request from Keystatic; merging it to `main` deploys. The current
setup commits straight to `main` with no review step.

**If the editor app is down,** edit locally (`npm run dev`, see
[On your own computer](#on-your-own-computer-fallback-or-for-bigger-changes))
or edit the `.mdoc` file in GitHub's web editor; both push to `main` and
deploy the same way.

### Optional: FTP upload with GitHub Actions

`.github/workflows/deploy.yml` is kept as a manual fallback only (Actions tab
> **Deploy to Hostinger over FTP (manual fallback)** > **Run workflow**). It
does not run on push. It runs `npm ci`, `npm run build`, then uploads `dist/`
to `public_html/` with
[FTP-Deploy-Action](https://github.com/SamKirkland/FTP-Deploy-Action). Only
changed files are uploaded. Do not use it together with Hostinger's Git
deployment for the same domain.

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
