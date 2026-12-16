import rss from '@astrojs/rss';
import { getPosts } from '../lib/content';
import { SITE } from '../data/site';

/** RSS feed of published blog posts, newest first. */
export async function GET(context) {
  const posts = await getPosts();
  return rss({
    title: `${SITE.name} journal`,
    description:
      'Patient articles from REVIND Aesthetics, Mohali: choosing a clinician, planning treatment around travel and weddings, and understanding skin and hair concerns.',
    site: context.site ?? SITE.url,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.publishedDate,
      link: `/blog/${post.id}/`,
      categories: post.data.category ? [post.data.category] : undefined,
    })),
    customData: `<language>${SITE.locale}</language>`,
    trailingSlash: true,
  });
}
