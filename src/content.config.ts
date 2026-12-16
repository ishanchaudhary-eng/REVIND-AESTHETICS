import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Mirrors keystatic.config.ts. Optional text fields arrive as '' or undefined.
const faqs = z.array(z.object({ question: z.string(), answer: z.string() })).default([]);
const seo = {
  title: z.string(),
  seoTitle: z.string().optional(),
  description: z.string(),
  ogImage: z.string().optional(),
};
const hero = {
  kicker: z.string().optional(),
  intro: z.string(),
  heroImage: z.string(),
  heroAlt: z.string().default(''),
};
// Related links after an article: any internal path (validated at build in src/lib/content.ts).
const related = z.array(z.object({ label: z.string(), href: z.string() })).default([]);
const loader = (dir: string) => glob({ pattern: '*.mdoc', base: `./src/content/${dir}` });

export const collections = {
  treatments: defineCollection({
    loader: loader('treatments'),
    schema: z.object({
      ...seo,
      ...hero,
      collection: z.string().nullable(),
      order: z.number().nullable().optional(),
      teaser: z.string().optional(),
      practicalLabel: z.string().optional(),
      notesHeading: z.string().optional(),
      notes: z
        .array(
          z.object({
            heading: z.string(),
            body: z.string(),
            linkText: z.string().optional(),
            linkHref: z.string().optional(),
            cta: z.boolean().default(false),
          }),
        )
        .default([]),
      faqs,
      draft: z.boolean().default(false),
    }),
  }),
  collections: defineCollection({
    loader: loader('collections'),
    schema: z.object({
      ...seo,
      ...hero,
      order: z.number().nullable().optional(),
      notesHeading: z.string().optional(),
      notesImage: z.string().optional(),
      notesImageAlt: z.string().default(''),
      decisionRows: z.array(z.object({ notice: z.string(), prepare: z.string() })).default([]),
      faqs,
    }),
  }),
  posts: defineCollection({
    loader: loader('posts'),
    schema: z.object({
      ...seo,
      ...hero,
      category: z.string().optional(),
      publishedDate: z.coerce.date(),
      updatedDate: z.coerce.date().nullable().optional(),
      author: z.string().default('Dr. Navdeep Sandhu'),
      cardImage: z.string().nullable().optional(),
      cardAlt: z.string().optional(),
      cardExcerpt: z.string().optional(),
      related,
      faqs,
      draft: z.boolean().default(false),
    }),
  }),
  guides: defineCollection({
    loader: loader('guides'),
    schema: z.object({
      ...seo,
      ...hero,
      parentLabel: z.string().optional(),
      parentHref: z.string().optional(),
      heroCta: z.boolean().default(false),
      related,
      faqs,
      draft: z.boolean().default(false),
    }),
  }),
};
