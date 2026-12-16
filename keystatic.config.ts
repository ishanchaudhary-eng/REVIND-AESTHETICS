import { config, fields, collection } from '@keystatic/core';

const image = (label: string) =>
  fields.image({ label, directory: 'public/images', publicPath: '/images/' });

const faqs = fields.array(
  fields.object({
    question: fields.text({ label: 'Question' }),
    answer: fields.text({ label: 'Answer', multiline: true }),
  }),
  { label: 'FAQs', itemLabel: (p) => p.fields.question.value },
);

const seo = {
  seoTitle: fields.text({ label: 'SEO title (leave blank for the default)' }),
  description: fields.text({
    label: 'Meta description (max 160 chars)',
    multiline: true,
    validation: { length: { max: 160 } },
  }),
  ogImage: image('Social share image (optional)'),
};

const hero = {
  kicker: fields.text({ label: 'Kicker' }),
  intro: fields.text({ label: 'Intro paragraph (hero)', multiline: true }),
  heroImage: image('Hero image'),
  heroAlt: fields.text({ label: 'Hero image alt text' }),
};

// Body images are uploaded to public/images and referenced as /images/<file>.
const markdocOptions = { image: { directory: 'public/images', publicPath: '/images/' } };

const body = () =>
  fields.markdoc({
    label: 'Content (each H2 becomes a section; an image directly before an H2 makes a photo chapter)',
    extension: 'mdoc',
    options: markdocOptions,
  });

/** Related links block shown after the article (any internal path, e.g. /party-peel/ or /costs/). */
const related = (label: string) =>
  fields.array(
    fields.object({
      label: fields.text({ label: 'Link text', validation: { length: { min: 1 } } }),
      href: fields.text({
        label: 'Link URL (site path, e.g. /party-peel/ or /blog/some-article/)',
        validation: { length: { min: 1 } },
      }),
    }),
    { label, itemLabel: (p) => `${p.fields.label.value || '(no text)'} → ${p.fields.href.value || '?'}` },
  );

/**
 * Where Keystatic reads and saves content.
 *
 * - `local` (default, `npm run dev`): writes straight into src/content and
 *   public/images on this computer; you commit and push yourself.
 * - `github` (PUBLIC_KEYSTATIC_STORAGE=github, always set by `npm run build:admin`):
 *   the editor app on admin.revindaesthetics.com. Editors sign in with GitHub
 *   and every Save is a commit straight to `main`, which redeploys the public
 *   site. Paths are the same (repo root = this folder), so image fields keep
 *   uploading to public/images and resolving as /images/<file>.
 *
 * PUBLIC_* values are inlined at build time, so this must be set when building,
 * not only when the server starts.
 */
const storage =
  import.meta.env.PUBLIC_KEYSTATIC_STORAGE === 'github'
    ? ({
        kind: 'github',
        repo: { owner: 'ishanchaudhary-eng', name: 'REVIND-AESTHETICS' },
      } as const)
    : ({ kind: 'local' } as const);

export default config({
  storage,
  collections: {
    treatments: collection({
      label: 'Treatments',
      slugField: 'title',
      path: 'src/content/treatments/*',
      format: { contentField: 'content' },
      schema: {
        title: fields.slug({ name: { label: 'Title (H1)' } }),
        ...seo,
        ...hero,
        collection: fields.relationship({ label: 'Collection', collection: 'collections' }),
        order: fields.integer({ label: 'Order within collection' }),
        teaser: fields.text({ label: 'Teaser for collection list (blank = intro)', multiline: true }),
        practicalLabel: fields.text({ label: 'TOC label for the practical notes' }),
        notesHeading: fields.text({ label: 'Practical notes heading' }),
        notes: fields.array(
          fields.object({
            heading: fields.text({ label: 'Heading (H3)' }),
            body: fields.text({ label: 'Body', multiline: true }),
            linkText: fields.text({ label: 'Link text (optional)' }),
            linkHref: fields.text({ label: 'Link URL (optional)' }),
            cta: fields.checkbox({ label: 'Show the booking button after this note' }),
          }),
          { label: 'Practical notes', itemLabel: (p) => p.fields.heading.value },
        ),
        faqs,
        draft: fields.checkbox({ label: 'Draft (hide from site)' }),
        content: body(),
      },
    }),
    collections: collection({
      label: 'Treatment collections',
      slugField: 'title',
      path: 'src/content/collections/*',
      format: { contentField: 'content' },
      schema: {
        title: fields.slug({ name: { label: 'Title (H1)' } }),
        ...seo,
        ...hero,
        order: fields.integer({ label: 'Order' }),
        notesHeading: fields.text({ label: 'Notes heading' }),
        notesImage: image('Notes image'),
        notesImageAlt: fields.text({ label: 'Notes image alt text' }),
        decisionRows: fields.array(
          fields.object({
            notice: fields.text({ label: 'What you notice' }),
            prepare: fields.text({ label: 'How to prepare', multiline: true }),
          }),
          { label: 'Decision table rows', itemLabel: (p) => p.fields.notice.value },
        ),
        faqs,
        content: fields.markdoc({
          label: 'Extra notes (shown after the table)',
          extension: 'mdoc',
          options: markdocOptions,
        }),
      },
    }),
    posts: collection({
      label: 'Blog posts',
      slugField: 'title',
      path: 'src/content/posts/*',
      format: { contentField: 'content' },
      schema: {
        title: fields.slug({ name: { label: 'Title (H1)' } }),
        ...seo,
        ...hero,
        category: fields.text({ label: 'Category' }),
        publishedDate: fields.date({ label: 'Published', validation: { isRequired: true } }),
        updatedDate: fields.date({ label: 'Last updated' }),
        author: fields.text({ label: 'Author', defaultValue: 'Dr. Navdeep Sandhu' }),
        cardImage: image('Blog card image (blank = hero image)'),
        cardAlt: fields.text({ label: 'Blog card image alt text (blank = hero alt)' }),
        cardExcerpt: fields.text({
          label: 'Blog card excerpt (blank = first sentence of the intro)',
          multiline: true,
        }),
        related: related('Related patient guides (links after the article)'),
        faqs,
        draft: fields.checkbox({ label: 'Draft (hide from site)' }),
        content: body(),
      },
    }),
    guides: collection({
      label: 'Guides (travel, costs)',
      slugField: 'title',
      path: 'src/content/guides/*',
      format: { contentField: 'content' },
      schema: {
        title: fields.slug({ name: { label: 'Title (H1)' } }),
        ...seo,
        ...hero,
        parentLabel: fields.text({ label: 'Breadcrumb parent label' }),
        parentHref: fields.text({ label: 'Breadcrumb parent URL' }),
        heroCta: fields.checkbox({ label: 'Show the booking button under the hero intro' }),
        related: related('Plan around your treatment (links after the article)'),
        faqs,
        draft: fields.checkbox({ label: 'Draft (hide from site)' }),
        content: body(),
      },
    }),
  },
});
