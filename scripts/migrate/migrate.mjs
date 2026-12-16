// NOTE: one-time migration. The .mdoc files are now hand-edited (meta descriptions were rewritten),
// so re-running this script would overwrite edited content. Do not run it again.
//
// Content migration: REVIND static HTML -> Keystatic/Astro .mdoc entries.
//
// Usage (from the app folder):  node scripts/migrate/migrate.mjs
// Optional env: REVIND_SRC=<path to the original static site>
//
// Reads the original pages with cheerio, writes
//   src/content/{treatments,collections,posts,guides}/<slug>.mdoc
// then re-reads every file it wrote, validates the frontmatter against a zod mirror of
// src/content.config.ts, round-trips each Markdoc body through @markdoc/markdoc and
// compares it block by block with the source, and writes scripts/migrate/REPORT.md.
// Exit code 1 when any validation error is found.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import YAML from 'yaml';
import Markdoc from '@markdoc/markdoc';
import { z } from 'zod';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../..');
const SRC = process.env.REVIND_SRC || 'I:/TSI/Revind/REVIND_Aesthetics_Website';
const OUT = path.join(APP, 'src/content');
const PUBLIC = path.join(APP, 'public');
const OLD_HOST = 'https://revind-aesthetics.iamvikramsandhu.chatgpt.site';

const POSTS = [
  'comparing-hair-transplant-clinics-from-canada',
  'brown-acne-marks-or-indented-scars',
  'chemical-peel-before-punjab-wedding',
];
// Source pages carry no publication date: placeholders, listed in REPORT.md.
// Chosen so newest-first order equals the blog.html card order (comparing first).
const POST_DATES = {
  'comparing-hair-transplant-clinics-from-canada': '2026-12-03',
  'brown-acne-marks-or-indented-scars': '2026-11-18',
  'chemical-peel-before-punjab-wedding': '2026-11-05',
};
const GUIDES = ['costs', 'canada-to-mohali', 'dubai-to-mohali', 'wedding-skin-planning'];
const NOT_COLLECTIONS = new Set(['blog', 'treatments']);
// og:type the layouts emit per collection (article for treatments/posts, website for guides/collections)
const OG_TYPE = { treatments: 'article', posts: 'article', guides: 'website', collections: 'website' };
const STD_CTA = { text: 'Book a free video consultation', href: '/contact/#video-consultation' };

// ---------------------------------------------------------------- report state
const anomalies = []; // { page, msg }
const unrepresented = []; // { page, what, text }
const errors = []; // validation errors
const note = (page, msg) => anomalies.push({ page, msg });
const lost = (page, what, text) => unrepresented.push({ page, what, text });

// ---------------------------------------------------------------- helpers
const load = (slug) => cheerio.load(fs.readFileSync(path.join(SRC, `${slug}.html`), 'utf8'));
const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
// Text preserved exactly; only flag (never silently change) stray whitespace.
function txt($, el, page, what) {
  const raw = $(el).text();
  if (raw !== raw.trim() || /\s{2,}|\n/.test(raw)) note(page, `whitespace normalised in ${what}: ${JSON.stringify(raw)}`);
  return clean(raw);
}

function rewriteHref(href, page) {
  if (href == null) return href;
  let h = href.trim();
  if (h.startsWith(OLD_HOST)) h = h.slice(OLD_HOST.length) || '/';
  if (/^(tel:|mailto:|https?:\/\/|#)/i.test(h)) return h;
  if (h === './' || h === '' || h === '/' || h === 'index.html') return '/';
  if (/^\/?(images|fonts)\//.test(h)) return '/' + h.replace(/^\//, '');
  const m = h.match(/^\/?([a-z0-9-]+)\.html(#.*)?$/i);
  if (m) {
    const slug = m[1];
    const frag = m[2] || '';
    if (slug === 'index') return '/' + frag;
    if (POSTS.includes(slug)) return `/blog/${slug}/${frag}`;
    return `/${slug}/${frag}`;
  }
  if (/^\/[a-z0-9/-]*\/(#.*)?$/i.test(h)) return h; // already clean
  note(page, `unrecognised link left as-is: ${href}`);
  return h;
}
const slugFromHref = (href) => {
  const m = String(href).match(/^(?:\.\/)?([a-z0-9-]+)\.html(?:#.*)?$/i);
  return m ? m[1] : null;
};
const sitePath = (src, page) => {
  const p = rewriteHref(src, page);
  if (!fs.existsSync(path.join(PUBLIC, p))) errors.push(`${page}: image not found in public/: ${p}`);
  return p;
};

function pageNode($) {
  const raw = $('script[type="application/ld+json"]').first().text();
  if (!raw) return null;
  return JSON.parse(raw)['@graph'].find((n) => String(n['@id'] || '').endsWith('#page')) || null;
}
const meta = ($, sel) => $(sel).attr('content');

// Markdown/Markdoc escaping for plain text. Validated afterwards by a Markdoc round-trip.
function escInline(s) {
  return s
    .replace(/[\\`*_[\]<>{}]/g, (m) => '\\' + m)
    .replace(/&(?=#?[A-Za-z0-9]+;)/g, '\\&');
}
// Escape block syntax at the start of an already inline-escaped paragraph.
function escBlockStart(md) {
  if (/^(#{1,6}(\s|$)|[-+](\s|$)|=+\s*$)/.test(md)) return '\\' + md;
  return md.replace(/^(\d+)([.)])(\s|$)/, '$1\\$2$3');
}

// Inline content of a <p>/<li>/<h*> as {text, links, md}.
function inline($, el, page, what) {
  let md = '';
  let text = '';
  const links = [];
  $(el)
    .contents()
    .each((_, n) => {
      if (n.type === 'text') {
        md += escInline(n.data);
        text += n.data;
      } else if (n.type === 'tag' && n.name === 'a') {
        const t = $(n).text();
        const href = rewriteHref($(n).attr('href'), page);
        md += `[${escInline(t)}](${href})`;
        text += t;
        links.push({ text: t, href });
      } else if (n.type === 'tag') {
        const t = $(n).text();
        lost(page, `<${n.name}> inside ${what} (kept as plain text)`, t);
        md += escInline(t);
        text += t;
      }
    });
  if (text !== text.trim()) note(page, `leading/trailing whitespace in ${what}`);
  return { text, links, md: escBlockStart(md) };
}

// ---------------------------------------------------------------- common extraction
function hero($, page) {
  const study = $('main > section.study');
  if (!study.length) throw new Error(`${page}: no section.study`);
  const img = study.find('img.main-plate');
  if (img.length !== 1) note(page, `expected 1 .main-plate, found ${img.length}`);
  const imgWrapClass = study.find('.study-image').attr('class');
  if (imgWrapClass !== 'study-image photo-pair') note(page, `hero image wrapper class is "${imgWrapClass}"`);
  const title = study.find('.study-title');
  const kids = title.children().toArray();
  let heroCta = false;
  const trail = title
    .find('nav.trail a')
    .toArray()
    .map((a) => ({ label: $(a).text(), href: $(a).attr('href') }));
  const kicker = title.children('p.kicker').first().text();
  const h1el = title.children('h1');
  if (h1el.find('*').length) note(page, `H1 contains markup: ${h1el.html()}`);
  const h1 = txt($, h1el, page, 'h1');
  const introEls = title.children('p:not(.kicker)');
  if (introEls.length !== 1) note(page, `expected 1 intro <p>, found ${introEls.length}`);
  if (introEls.first().children().length) lost(page, 'markup inside hero intro', introEls.first().html());
  const intro = txt($, introEls.first(), page, 'intro');
  for (const k of kids) {
    const tag = k.name + ($(k).attr('class') ? '.' + $(k).attr('class') : '');
    if (!['nav.trail', 'p.kicker', 'h1', 'p'].includes(tag)) {
      if (tag === 'a.video-cta') {
        heroCta = true;
        const t = $(k).text();
        const hr = rewriteHref($(k).attr('href'), page);
        if (t !== STD_CTA.text || hr !== STD_CTA.href) lost(page, 'non-standard hero booking button', `${t} -> ${hr}`);
      } else lost(page, `unexpected element in hero: ${tag}`, $(k).text());
    }
  }
  const heroImage = sitePath(img.attr('src'), page);
  const heroAlt = img.attr('alt') ?? '';
  const ogRaw = meta($, 'meta[property="og:image"]');
  let ogImage;
  if (ogRaw) {
    const ogPath = sitePath(new URL(ogRaw, OLD_HOST + '/').pathname, page);
    if (ogPath !== heroImage) ogImage = ogPath;
  }
  const description = meta($, 'meta[name="description"]') ?? '';
  const ogDesc = meta($, 'meta[property="og:description"]');
  if (ogDesc !== description) note(page, 'og:description differs from meta description');
  const docTitle = $('title').text();
  const ogTitle = meta($, 'meta[property="og:title"]');
  if (ogTitle !== docTitle) note(page, `og:title differs from <title>: ${ogTitle}`);
  const ogType = meta($, 'meta[property="og:type"]');
  return { h1, kicker, intro, heroImage, heroAlt, ogImage, description, docTitle, trail, heroCta, ogType };
}

// TOC labels must equal the H2 texts (the layout derives the TOC from headings).
function checkToc($, page, sections, opts = {}) {
  const tocLinks = $('.reader aside nav a').toArray().map((a) => ({ href: $(a).attr('href'), text: $(a).text() }));
  const tocKicker = $('.reader aside nav p.kicker').text();
  if (tocKicker !== 'In this guide') lost(page, 'TOC kicker differs from "In this guide"', tocKicker);
  const expected = [];
  if (opts.practicalLabel !== undefined) expected.push({ href: '#practical', text: opts.practicalLabel });
  sections.forEach((s, i) => expected.push({ href: `#section-${i + 1}`, text: s.heading }));
  if (opts.answers) expected.push({ href: '#answers', text: 'Common questions' });
  const a = JSON.stringify(tocLinks);
  const b = JSON.stringify(expected);
  if (a !== b) lost(page, 'TOC differs from what headings would generate', `source ${a}`);
}

// numbered body sections -> blocks
function bodySections($, page) {
  const secs = $('.reader > article > section[id^="section-"]').toArray();
  const out = [];
  secs.forEach((s, i) => {
    const id = $(s).attr('id');
    if (id !== `section-${i + 1}`) note(page, `section id ${id} out of sequence (expected section-${i + 1})`);
    const cls = $(s).attr('class') || '';
    const sec = { heading: null, image: null, paras: [] };
    $(s)
      .children()
      .each((j, c) => {
        if (c.name === 'img') {
          if (j !== 0) note(page, `${id}: image not first`);
          if ($(c).attr('loading') !== 'lazy') note(page, `${id}: image without loading=lazy`);
          sec.image = { src: sitePath($(c).attr('src'), page), alt: $(c).attr('alt') ?? '' };
        } else if (c.name === 'h2') {
          sec.heading = inline($, c, page, `${id} h2`);
        } else if (c.name === 'p') {
          sec.paras.push(inline($, c, page, `${id} p`));
        } else lost(page, `unexpected <${c.name}> in ${id}`, $(c).text());
      });
    if (!!sec.image !== /\bphoto-chapter\b/.test(cls)) note(page, `${id}: photo-chapter class/image mismatch (class="${cls}")`);
    if (cls && cls !== 'photo-chapter') note(page, `${id}: extra classes "${cls}"`);
    out.push(sec);
  });
  // anything else inside the article?
  $('.reader > article')
    .children()
    .each((_, c) => {
      const id = $(c).attr('id') || '';
      if (!(c.name === 'section' && (/^section-\d+$/.test(id) || id === 'answers' || id === 'practical')))
        lost(page, `unexpected article child <${c.name} id="${id}">`, $(c).text());
    });
  return out;
}
function sectionsToBlocks(sections) {
  const blocks = [];
  for (const s of sections) {
    if (s.image) blocks.push({ type: 'img', src: s.image.src, alt: s.image.alt });
    blocks.push({ type: 'h2', text: s.heading.text, links: s.heading.links, md: s.heading.md });
    for (const p of s.paras) blocks.push({ type: 'p', text: p.text, links: p.links, md: p.md });
  }
  return blocks;
}
function blocksToMd(blocks) {
  const parts = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'img') parts.push(`![${escInline(b.alt)}](${b.src})`);
    else if (b.type === 'h2') parts.push(`## ${b.md}`);
    else if (b.type === 'h3') parts.push(`### ${b.md}`);
    else if (b.type === 'p') parts.push(b.md);
    else if (b.type === 'ul') parts.push(b.items.map((it) => `- ${it.md}`).join('\n'));
  }
  return parts.join('\n\n') + '\n';
}

// FAQ <details> list
function faqsFrom($, container, page, variant) {
  const out = [];
  container.find('details').each((i, d) => {
    const cls = $(d).attr('class') || '';
    const open = $(d).attr('open') !== undefined;
    if (open !== (i === 0)) note(page, `FAQ ${i + 1}: open=${open}`);
    if (variant === 'article' && cls !== 'answer-pair') note(page, `FAQ ${i + 1}: class "${cls}"`);
    if (variant === 'page' && cls !== (i === 0 ? 'answer-pair' : '')) note(page, `FAQ ${i + 1}: class "${cls}" (page variant expects answer-pair on the first only)`);
    const ps = $(d).children('p');
    if (ps.length !== 1) note(page, `FAQ ${i + 1}: ${ps.length} answer paragraphs (joined with a blank line)`);
    ps.each((_, p) => {
      if ($(p).children().length) lost(page, `markup inside FAQ ${i + 1} answer (kept as plain text)`, $(p).html());
    });
    const summary = $(d).children('summary');
    if (summary.children().length) lost(page, `markup inside FAQ ${i + 1} question`, summary.html());
    out.push({
      question: txt($, summary, page, `FAQ ${i + 1} question`),
      answer: ps.toArray().map((p) => txt($, p, page, `FAQ ${i + 1} answer`)).join('\n\n'),
    });
  });
  return out;
}

function relatedLinks($, page, kickerText) {
  const sec = $('main > section.reading').filter((_, s) => $(s).children('p.kicker').text() === kickerText);
  if (!sec.length) return null;
  return sec
    .find('.route-links a')
    .toArray()
    .map((a) => ({ label: $(a).text(), href: rewriteHref($(a).attr('href'), page) }));
}

// ---------------------------------------------------------------- classify pages
const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.html'));
const types = {};
for (const f of files) {
  const slug = f.replace(/\.html$/, '');
  const node = pageNode(load(slug));
  types[slug] = node ? node['@type'] : null;
}
const treatmentSlugs = Object.keys(types).filter((s) => types[s] === 'MedicalWebPage').sort();
const collectionSlugs = Object.keys(types).filter((s) => types[s] === 'CollectionPage' && !NOT_COLLECTIONS.has(s)).sort();

// ---------------------------------------------------------------- collections (first: membership)
const collections = {};
const membership = {}; // treatmentSlug -> { collection, order, teaser, rowTitle }
const lib = load('treatments');
const dirOrder = lib('.directory-block h3 a')
  .toArray()
  .map((a) => slugFromHref(lib(a).attr('href')));
const folioOrder = lib('.folio-entry .folio-panel a.folio-link')
  .toArray()
  .map((a) => slugFromHref(lib(a).attr('href')));
const dirMembers = {};
lib('.directory-block').each((_, b) => {
  const c = slugFromHref(lib(b).find('h3 a').attr('href'));
  dirMembers[c] = lib(b)
    .find('.route-links a')
    .toArray()
    .map((a) => slugFromHref(lib(a).attr('href')));
});

for (const slug of collectionSlugs) {
  const $ = load(slug);
  const h = hero($, slug);
  const notes = $('main > section.reading.collection-notes');
  const kids = notes.children().toArray();
  let notesImage, notesImageAlt = '', notesHeading;
  const decisionRows = [];
  const blocks = [];
  let seenTable = false;
  for (const k of kids) {
    if (k.name === 'figure') {
      const im = $(k).find('img');
      notesImage = sitePath(im.attr('src'), slug);
      notesImageAlt = im.attr('alt') ?? '';
      if ($(k).children().length !== 1 || im.attr('loading') !== 'lazy') note(slug, 'figure is not a single lazy <img>');
    } else if (k.name === 'h2' && !seenTable) {
      notesHeading = txt($, k, slug, 'notes h2');
    } else if (k.name === 'table') {
      seenTable = true;
      if ($(k).attr('class') !== 'decisions') note(slug, `table class "${$(k).attr('class')}"`);
      const head = $(k).find('thead th').toArray().map((t) => $(t).text());
      if (head.join('|') !== 'What you notice|How to prepare') lost(slug, 'decision table header labels', head.join(' | '));
      $(k)
        .find('tbody tr')
        .each((_, tr) => {
          const th = $(tr).children('th');
          const td = $(tr).children('td');
          if (th.attr('scope') !== 'row' || th.length !== 1 || td.length !== 1) note(slug, 'unexpected decision row shape');
          if (th.children().length || td.children().length) lost(slug, 'markup inside decision table cell', $(tr).html());
          decisionRows.push({ notice: txt($, th, slug, 'decision th'), prepare: txt($, td, slug, 'decision td') });
        });
    } else if (seenTable && k.name === 'h3') {
      const t = inline($, k, slug, 'notes h3');
      blocks.push({ type: 'h3', ...t });
    } else if (seenTable && k.name === 'ul') {
      blocks.push({ type: 'ul', items: $(k).children('li').toArray().map((li) => inline($, li, slug, 'notes li')) });
    } else if (seenTable && k.name === 'p') {
      blocks.push({ type: 'p', ...inline($, k, slug, 'notes p') });
    } else lost(slug, `unexpected <${k.name}> in collection notes`, $(k).text());
  }
  // child list
  const explore = $('main > section.reading').not('.collection-notes');
  const exploreKicker = explore.children('p.kicker').text();
  if (exploreKicker !== 'Explore the options') lost(slug, 'index-row list kicker', exploreKicker);
  const rows = explore.find('a.index-row').toArray();
  rows.forEach((a, i) => {
    const t = slugFromHref($(a).attr('href'));
    if (membership[t]) note(slug, `${t} is also listed by ${membership[t].collection}; keeping the first`);
    else membership[t] = { collection: slug, order: i + 1, rowTitle: $(a).children('h3').text(), rowText: $(a).children('p').text() };
    if ($(a).children('span.open-ring').text() !== '+') note(slug, `index-row ${t}: open-ring missing`);
  });
  const faqs = faqsFrom($, $('main > section.page-answers'), slug, 'page');
  const pa = $('main > section.page-answers > h2').text();
  if (pa !== 'Patient questions') lost(slug, 'page-answers heading', pa);
  const topSeq = $('main').children().toArray().map((e) => e.name + '.' + ($(e).attr('class') || '')).join(' ');
  if (topSeq !== 'section.study section.reading collection-notes section.reading div.travel-line section.page-answers section.video-invite')
    note(slug, `main layout differs: ${topSeq}`);
  if (h.heroCta) lost(slug, 'booking button inside the hero on a collection (no field)', STD_CTA.text);
  checkOgType('collections', slug, h);
  const order = dirOrder.indexOf(slug) + 1 || null;
  collections[slug] = {
    $,
    h,
    fm: {
      title: h.h1,
      seoTitle: undefined,
      description: h.description,
      ogImage: h.ogImage,
      kicker: h.kicker,
      intro: h.intro,
      heroImage: h.heroImage,
      heroAlt: h.heroAlt,
      order,
      notesHeading,
      notesImage,
      notesImageAlt,
      decisionRows,
      faqs,
    },
    blocks,
    childCount: rows.length,
  };
  const expTitle = `${h.h1} treatments and consultations | REVIND Aesthetics`;
  if (h.docTitle !== expTitle) collections[slug].fm.seoTitle = h.docTitle;
  // breadcrumb check
  const tr = h.trail.map((x) => `${x.label}=${x.href}`).join(' > ');
  if (tr !== 'Home=./ > Treatment library=treatments.html') lost(slug, 'breadcrumb trail differs from Home > Treatment library', tr);
}

// ---------------------------------------------------------------- treatments
const treatments = {};
for (const slug of treatmentSlugs) {
  const $ = load(slug);
  const h = hero($, slug);
  const node = pageNode($);
  if (node.name !== `${h.h1} | Treatment guide`) lost(slug, 'JSON-LD page name differs from "${title} | Treatment guide"', node.name);
  // practical notes
  const prac = $('#practical');
  if (prac.attr('class') !== 'procedure-notes') note(slug, `#practical class "${prac.attr('class')}"`);
  let notesHeading;
  const notes = [];
  let cur = null;
  let ctaCount = 0;
  prac.children().each((_, c) => {
    const cls = $(c).attr('class') || '';
    if (c.name === 'h2') notesHeading = txt($, c, slug, 'notes h2');
    else if (c.name === 'h3') {
      cur = { heading: txt($, c, slug, 'note h3'), body: '', cta: false };
      notes.push(cur);
    } else if (c.name === 'p' && $(c).children().length === 1 && $(c).children('a').length === 1 && $(c).text() === $(c).children('a').text()) {
      if (!cur) return note(slug, 'link paragraph before first note');
      if (cur.linkHref) note(slug, `note "${cur.heading}" has more than one link paragraph; keeping the first`);
      else {
        cur.linkText = $(c).children('a').text();
        cur.linkHref = rewriteHref($(c).children('a').attr('href'), slug);
      }
    } else if (c.name === 'p') {
      if (!cur) return lost(slug, 'paragraph before the first note heading', $(c).text());
      if ($(c).children().length) lost(slug, `markup inside note "${cur.heading}" body (kept as plain text)`, $(c).html());
      if (cur.linkHref) note(slug, `note "${cur.heading}": body paragraph after its link (order not representable)`);
      if (cur.body) note(slug, `note "${cur.heading}": several body paragraphs joined with a blank line`);
      cur.body = cur.body ? `${cur.body}\n\n${txt($, c, slug, 'note p')}` : txt($, c, slug, 'note p');
    } else if (c.name === 'a' && /\bvideo-cta\b/.test(cls)) {
      ctaCount++;
      if (!cur) return note(slug, 'booking button before first note');
      cur.cta = true;
      const t = $(c).text();
      const hr = rewriteHref($(c).attr('href'), slug);
      if (t !== STD_CTA.text || hr !== STD_CTA.href) lost(slug, 'non-standard booking button', `${t} -> ${hr}`);
    } else lost(slug, `unexpected <${c.name}> in procedure notes`, $(c).text());
  });
  if (ctaCount !== 1) note(slug, `${ctaCount} booking buttons in procedure notes`);
  const lastNote = notes[notes.length - 1];
  if (lastNote && !lastNote.cta) note(slug, 'the booking button does not follow the last note');
  const practicalLabel = $('.reader aside nav a[href="#practical"]').first().text();
  const sections = bodySections($, slug);
  checkToc($, slug, sections.map((s) => ({ heading: s.heading.text })), { practicalLabel, answers: true });
  const faqs = faqsFrom($, $('#answers'), slug, 'article');
  if ($('#answers > h2').text() !== 'Common questions') lost(slug, 'answers heading', $('#answers > h2').text());
  const m = membership[slug];
  if (!m) note(slug, 'not listed by any collection page');
  const trailColl = h.trail[2] ? slugFromHref(h.trail[2].href) : null;
  if (m && trailColl !== m.collection) note(slug, `breadcrumb collection ${trailColl} differs from index-row collection ${m.collection}`);
  const tr = h.trail.slice(0, 2).map((x) => `${x.label}=${x.href}`).join(' > ');
  if (tr !== 'Home=./ > Treatments=treatments.html' || h.trail.length !== 3) lost(slug, 'breadcrumb trail shape differs', h.trail.map((x) => x.label).join(' > '));
  if (m && collections[m.collection] && h.trail[2] && h.trail[2].label !== collections[m.collection].fm.title)
    lost(slug, 'breadcrumb label for the collection differs from the collection title', h.trail[2].label);
  if (m && m.rowTitle !== h.h1) lost(slug, `collection index-row title differs from H1 (on ${m.collection})`, m.rowTitle);
  if (h.kicker !== 'Treatment guide') note(slug, `kicker "${h.kicker}"`);
  const fm = {
    title: h.h1,
    seoTitle: undefined,
    description: h.description,
    ogImage: h.ogImage,
    kicker: h.kicker,
    intro: h.intro,
    heroImage: h.heroImage,
    heroAlt: h.heroAlt,
    collection: m ? m.collection : null,
    order: m ? m.order : null,
    teaser: m && m.rowText !== h.intro ? m.rowText : undefined,
    practicalLabel,
    notesHeading,
    // schema field order: heading, body, linkText?, linkHref?, cta
    notes: notes.map((n) => ({ heading: n.heading, body: n.body, linkText: n.linkText, linkHref: n.linkHref, cta: n.cta })),
    faqs,
    draft: false,
  };
  if (h.docTitle !== `${h.h1} | Treatment guide | REVIND Aesthetics`) fm.seoTitle = h.docTitle;
  if (h.heroCta) lost(slug, 'booking button inside the hero on a treatment (no field)', STD_CTA.text);
  checkOgType('treatments', slug, h);
  treatments[slug] = { fm, blocks: sectionsToBlocks(sections), h };
}

// ---------------------------------------------------------------- posts & guides
function articleCommon($, slug) {
  const h = hero($, slug);
  const sections = bodySections($, slug);
  checkToc($, slug, sections.map((s) => ({ heading: s.heading.text })), { answers: true });
  if ($('#practical').length) lost(slug, 'procedure notes on a non-treatment page', $('#practical').text());
  const faqs = faqsFrom($, $('#answers'), slug, 'article');
  if ($('#answers > h2').text() !== 'Common questions') lost(slug, 'answers heading', $('#answers > h2').text());
  return { h, sections, faqs };
}
// Related links keep the exact source label and (clean) target; targets are checked after writing.
function relatedItems(slug, links, kickerText) {
  if (!links) {
    note(slug, `no "${kickerText}" block (related left empty)`);
    return [];
  }
  return links.map((l) => ({ label: l.label, href: l.href }));
}
function checkOgType(coll, slug, h) {
  if (h.ogType !== OG_TYPE[coll]) note(slug, `og:type "${h.ogType}" differs from the ${coll} default "${OG_TYPE[coll]}"`);
}

// blog.html cards: image, alt and excerpt are stored on the post (cardImage/cardAlt/cardExcerpt).
const blogCards = {};
const blogCardOrder = [];
{
  const $ = load('blog');
  $('a.journal-story').each((_, a) => {
    const s = slugFromHref($(a).attr('href'));
    blogCardOrder.push(s);
    blogCards[s] = {
      image: sitePath($(a).find('figure img').attr('src'), 'blog'),
      alt: $(a).find('figure img').attr('alt') ?? '',
      kicker: $(a).children('p.kicker').text(),
      title: $(a).children('h2').text(),
      excerpt: $(a).children('p:not(.kicker)').text(),
    };
  });
}

const posts = {};
for (const slug of POSTS) {
  const $ = load(slug);
  const { h, sections, faqs } = articleCommon($, slug);
  const [category, rest] = h.kicker.split(' · ');
  if (rest !== 'REVIND journal') note(slug, `kicker after the middot is "${rest}"`);
  const links = relatedLinks($, slug, 'Related patient guides');
  const fm = {
    title: h.h1,
    seoTitle: undefined,
    description: h.description,
    ogImage: h.ogImage,
    kicker: h.kicker,
    intro: h.intro,
    heroImage: h.heroImage,
    heroAlt: h.heroAlt,
    category,
    publishedDate: POST_DATES[slug],
    // written explicitly (= schema default): a Keystatic save could otherwise store '' and bypass the zod default
    author: 'Dr. Navdeep Sandhu',
    cardImage: blogCards[slug]?.image,
    cardAlt: blogCards[slug]?.alt,
    cardExcerpt: blogCards[slug]?.excerpt,
    related: relatedItems(slug, links, 'Related patient guides'),
    faqs,
    draft: false,
  };
  if (h.docTitle !== `${h.h1} | REVIND Aesthetics`) fm.seoTitle = h.docTitle;
  if (!blogCards[slug]) note(slug, 'no card on blog.html (card fields left empty)');
  if (h.heroCta) lost(slug, 'booking button inside the hero on a blog post (posts have no heroCta field)', STD_CTA.text);
  checkOgType('posts', slug, h);
  const tr = h.trail.map((x) => `${x.label}=${x.href}`).join(' > ');
  if (tr !== 'Home=./ > Blog=blog.html') lost(slug, 'breadcrumb differs from Home > Blog', tr);
  // BlogPosting node
  const g = JSON.parse($('script[type="application/ld+json"]').first().text())['@graph'];
  const bp = g.find((n) => n['@type'] === 'BlogPosting');
  if (!bp) note(slug, 'no BlogPosting node');
  else {
    const img = rewriteHref(bp.image, slug);
    if (img !== h.heroImage) lost(slug, `BlogPosting.image differs from the hero image (${h.heroImage})`, img);
    for (const k of ['author', 'datePublished', 'dateModified']) if (bp[k]) note(slug, `BlogPosting has ${k}: ${JSON.stringify(bp[k])}`);
  }
  posts[slug] = { fm, blocks: sectionsToBlocks(sections), h };
}

const guides = {};
for (const slug of GUIDES) {
  const $ = load(slug);
  const { h, sections, faqs } = articleCommon($, slug);
  const links = relatedLinks($, slug, 'Plan around your treatment');
  const parent = h.trail.length > 1 ? h.trail[h.trail.length - 1] : null;
  if (h.trail[0] && (h.trail[0].label !== 'Home' || h.trail[0].href !== './')) note(slug, 'first breadcrumb is not Home');
  if (h.trail.length > 2) lost(slug, 'breadcrumb deeper than Home > parent', h.trail.map((x) => x.label).join(' > '));
  const fm = {
    title: h.h1,
    seoTitle: undefined,
    description: h.description,
    ogImage: h.ogImage,
    kicker: h.kicker,
    intro: h.intro,
    heroImage: h.heroImage,
    heroAlt: h.heroAlt,
    parentLabel: parent ? parent.label : undefined,
    parentHref: parent ? rewriteHref(parent.href, slug) : undefined,
    heroCta: h.heroCta,
    related: relatedItems(slug, links, 'Plan around your treatment'),
    faqs,
    draft: false,
  };
  checkOgType('guides', slug, h);
  if (h.docTitle !== `${h.h1} | REVIND Aesthetics`) fm.seoTitle = h.docTitle;
  // position of the related block relative to the reader
  const seq = $('main').children().toArray().map((e) => e.name + '.' + ($(e).attr('class') || '')).join(' ');
  guides[slug] = { fm, blocks: sectionsToBlocks(sections), h, seq };
}

// ---------------------------------------------------------------- write
function frontmatter(fm) {
  const o = {};
  for (const [k, v] of Object.entries(fm)) if (v !== undefined) o[k] = v;
  return YAML.stringify(o, { lineWidth: 0, minContentWidth: 0, defaultStringType: 'PLAIN', defaultKeyType: 'PLAIN' });
}
const written = [];
function writeEntry(coll, slug, fm, blocks) {
  const dir = path.join(OUT, coll);
  fs.mkdirSync(dir, { recursive: true });
  const body = blocks.length ? blocksToMd(blocks) : '';
  const file = path.join(dir, `${slug}.mdoc`);
  fs.writeFileSync(file, `---\n${frontmatter(fm)}---\n${body}`, 'utf8');
  written.push({ coll, slug, file, fm, blocks });
}
for (const [s, e] of Object.entries(treatments)) writeEntry('treatments', s, e.fm, e.blocks);
for (const [s, e] of Object.entries(collections)) writeEntry('collections', s, e.fm, e.blocks);
for (const [s, e] of Object.entries(posts)) writeEntry('posts', s, e.fm, e.blocks);
for (const [s, e] of Object.entries(guides)) writeEntry('guides', s, e.fm, e.blocks);

// ---------------------------------------------------------------- validate
const faqsZ = z.array(z.object({ question: z.string(), answer: z.string() }).strict()).default([]);
const seo = { title: z.string().min(1), seoTitle: z.string().optional(), description: z.string(), ogImage: z.string().optional() };
const relatedZ = z.array(z.object({ label: z.string().min(1), href: z.string().min(1) }).strict()).default([]);
const heroZ = { kicker: z.string().optional(), intro: z.string(), heroImage: z.string(), heroAlt: z.string().default('') };
const schemas = {
  treatments: z
    .object({
      ...seo,
      ...heroZ,
      collection: z.string().nullable(),
      order: z.number().int().nullable().optional(),
      teaser: z.string().optional(),
      practicalLabel: z.string().optional(),
      notesHeading: z.string().optional(),
      notes: z
        .array(z.object({ heading: z.string(), body: z.string(), linkText: z.string().optional(), linkHref: z.string().optional(), cta: z.boolean().default(false) }).strict())
        .default([]),
      faqs: faqsZ,
      draft: z.boolean().default(false),
    })
    .strict(),
  collections: z
    .object({
      ...seo,
      ...heroZ,
      order: z.number().int().nullable().optional(),
      notesHeading: z.string().optional(),
      notesImage: z.string().optional(),
      notesImageAlt: z.string().default(''),
      decisionRows: z.array(z.object({ notice: z.string(), prepare: z.string() }).strict()).default([]),
      faqs: faqsZ,
    })
    .strict(),
  posts: z
    .object({
      ...seo,
      ...heroZ,
      category: z.string().optional(),
      publishedDate: z.coerce.date(),
      updatedDate: z.coerce.date().nullable().optional(),
      author: z.string().default('Dr. Navdeep Sandhu'),
      cardImage: z.string().nullable().optional(),
      cardAlt: z.string().optional(),
      cardExcerpt: z.string().optional(),
      related: relatedZ,
      faqs: faqsZ,
      draft: z.boolean().default(false),
    })
    .strict(),
  guides: z
    .object({
      ...seo,
      ...heroZ,
      parentLabel: z.string().optional(),
      parentHref: z.string().optional(),
      heroCta: z.boolean().default(false),
      related: relatedZ,
      faqs: faqsZ,
      draft: z.boolean().default(false),
    })
    .strict(),
};

function astBlocks(node, acc = []) {
  for (const c of node.children) {
    if (c.type === 'heading') {
      const t = inlineFromAst(c);
      acc.push({ type: 'h' + c.attributes.level, ...t });
    } else if (c.type === 'paragraph') {
      const imgs = [];
      walk(c, (n) => n.type === 'image' && imgs.push(n));
      if (imgs.length) {
        const t = inlineFromAst(c);
        if (imgs.length !== 1 || t.text !== '') acc.push({ type: 'bad-image-paragraph' });
        else acc.push({ type: 'img', src: imgs[0].attributes.src, alt: imgs[0].attributes.alt });
      } else acc.push({ type: 'p', ...inlineFromAst(c) });
    } else if (c.type === 'list') {
      acc.push({ type: c.attributes.ordered ? 'ol' : 'ul', items: c.children.map((it) => inlineFromAst(it)) });
    } else acc.push({ type: 'unexpected:' + c.type });
  }
  return acc;
}
function walk(n, fn) {
  fn(n);
  for (const c of n.children || []) walk(c, fn);
}
function inlineFromAst(n) {
  let text = '';
  const links = [];
  walk(n, (x) => {
    if (x.type === 'text') text += x.attributes.content;
    if (x.type === 'link') {
      let lt = '';
      walk(x, (y) => y.type === 'text' && (lt += y.attributes.content));
      links.push({ text: lt, href: x.attributes.href });
    }
    if (x.type === 'softbreak' || x.type === 'hardbreak') text += '\n';
    if (x.type === 'tag') text += '{%tag%}';
  });
  return { text, links };
}
const norm = (blocks) =>
  JSON.stringify(
    blocks.map((b) =>
      b.type === 'ul'
        ? { type: 'ul', items: b.items.map((i) => ({ text: i.text, links: i.links })) }
        : b.type === 'img'
          ? { type: 'img', src: b.src, alt: b.alt }
          : { type: b.type, text: b.text, links: b.links },
    ),
  );

const slugsBy = {
  treatments: new Set(Object.keys(treatments)),
  collections: new Set(Object.keys(collections)),
};
// every public source page, as its clean site path
const knownPaths = new Set(
  files.map((f) => f.replace(/\.html$/, '')).map((s) => (s === 'index' ? '/' : POSTS.includes(s) ? `/blog/${s}/` : `/${s}/`)),
);
const knownPath = (href) => knownPaths.has(String(href).replace(/#.*$/, ''));
const descLong = [];
for (const w of written) {
  const raw = fs.readFileSync(w.file, 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) {
    errors.push(`${w.coll}/${w.slug}: cannot split frontmatter`);
    continue;
  }
  let data;
  try {
    data = YAML.parse(m[1]);
  } catch (e) {
    errors.push(`${w.coll}/${w.slug}: YAML parse error ${e.message}`);
    continue;
  }
  const r = schemas[w.coll].safeParse(data);
  if (!r.success) errors.push(`${w.coll}/${w.slug}: schema: ${r.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join('; ')}`);
  // round-trip values (YAML must reproduce exactly what was extracted)
  const expect = JSON.parse(JSON.stringify(w.fm));
  if (JSON.stringify(data) !== JSON.stringify(expect)) errors.push(`${w.coll}/${w.slug}: YAML round-trip differs`);
  // relationships
  if (w.coll === 'treatments' && data.collection && !slugsBy.collections.has(data.collection)) errors.push(`${w.slug}: unknown collection ${data.collection}`);
  for (const r of data.related || []) if (!knownPath(r.href)) errors.push(`${w.slug}: related link to unknown page ${r.href}`);
  // keystatic description limit
  if ((data.description || '').length > 160) descLong.push({ coll: w.coll, slug: w.slug, len: data.description.length });
  // forbidden strings
  if (raw.includes('chatgpt.site')) errors.push(`${w.coll}/${w.slug}: old host present`);
  if (/\.html\b/.test(raw)) errors.push(`${w.coll}/${w.slug}: ".html" present`);
  // markdoc
  const ast = Markdoc.parse(m[2]);
  const verr = Markdoc.validate(ast, {});
  if (verr.length) errors.push(`${w.coll}/${w.slug}: markdoc: ${verr.map((v) => v.error.message).join('; ')}`);
  const got = norm(astBlocks(ast));
  const exp = norm(w.blocks);
  if (got !== exp) errors.push(`${w.coll}/${w.slug}: markdoc round-trip differs\n  got ${got}\n  exp ${exp}`);
  // photo-chapter convention: image directly followed by H2 (treatments/posts/guides)
  if (w.coll !== 'collections') {
    const bl = astBlocks(ast);
    bl.forEach((b, i) => {
      if (b.type === 'img' && (!bl[i + 1] || bl[i + 1].type !== 'h2')) errors.push(`${w.slug}: image not followed by an H2`);
    });
  }
}

// ---------------------------------------------------------------- extra source facts for the report
const extra = [];
// blog cards
{
  const $ = load('blog');
  $('a.journal-story').each((_, a) => {
    const s = slugFromHref($(a).attr('href'));
    const img = rewriteHref($(a).find('img').attr('src'), 'blog');
    const alt = $(a).find('img').attr('alt');
    const k = $(a).children('p.kicker').text();
    const h2 = $(a).children('h2').text();
    const p = $(a).children('p:not(.kicker)').text();
    const e = posts[s];
    if (!e) return extra.push(`blog.html card links to unknown post ${s}`);
    const diffs = [];
    if (img !== e.fm.cardImage || alt !== e.fm.cardAlt) diffs.push(`card image \`${img}\` / alt "${alt}" not stored in cardImage/cardAlt`);
    if (p !== e.fm.cardExcerpt) diffs.push(`card excerpt not stored in cardExcerpt: "${p}"`);
    if (k !== e.fm.category) diffs.push(`card kicker "${k}" differs from category`);
    if (h2 !== e.fm.title) diffs.push(`card title "${h2}" differs from title`);
    for (const d of diffs) lost(`blog (card for ${s})`, 'blog index card data with no posts field', d);
  });
}
// international guide rows
{
  const $ = load('international');
  $('a.index-row').each((_, a) => {
    const s = slugFromHref($(a).attr('href'));
    const e = guides[s];
    if (!e) return;
    const h3 = $(a).children('h3').text();
    const p = $(a).children('p').text();
    if (h3 !== e.fm.title) lost(`international (row for ${s})`, 'guide index-row title differs', h3);
    if (p !== e.fm.description && p !== e.fm.intro) lost(`international (row for ${s})`, 'guide index-row text differs from description', p);
  });
}
// treatments.html directory vs collection membership
for (const [c, list] of Object.entries(dirMembers)) {
  const fromRows = Object.entries(membership)
    .filter(([, m]) => m.collection === c)
    .sort((a, b) => a[1].order - b[1].order)
    .map(([t]) => t);
  if (JSON.stringify(list) !== JSON.stringify(fromRows))
    extra.push(`treatments.html directory order for **${c}** differs from the collection page's index-row order: directory \`${list.join(', ')}\` vs index rows \`${fromRows.join(', ')}\``);
}
for (const c of Object.keys(collections)) {
  const dirImg = lib(`.directory-block a[href="${c}.html"] img`).attr('src');
  if (dirImg && rewriteHref(dirImg, 'treatments') !== collections[c].fm.heroImage)
    extra.push(`treatments.html directory image for **${c}** is \`${rewriteHref(dirImg, 'treatments')}\` (alt "${lib(`.directory-block a[href="${c}.html"] img`).attr('alt')}"); the collection heroImage is \`${collections[c].fm.heroImage}\``);
}
if (JSON.stringify(folioOrder) !== JSON.stringify(dirOrder))
  extra.push(`treatments.html uses two collection orders: the folio accordion \`${folioOrder.join(', ')}\` and the directory \`${dirOrder.join(', ')}\`. Collection \`order\` follows the directory (matches the brief).`);
for (const s of Object.keys(membership)) if (!treatments[s]) extra.push(`index-row link to ${s}, which is not a treatment page`);

// ---------------------------------------------------------------- REPORT.md
const counts = written.reduce((a, w) => ((a[w.coll] = (a[w.coll] || 0) + 1), a), {});
const allEntries = [
  ...Object.entries(treatments).map(([s, e]) => ['treatments', s, e]),
  ...Object.entries(collections).map(([s, e]) => ['collections', s, e]),
  ...Object.entries(posts).map(([s, e]) => ['posts', s, e]),
  ...Object.entries(guides).map(([s, e]) => ['guides', s, e]),
];
const truncated = allEntries.filter(([, , e]) => e.fm.description.endsWith('…'));
const mdEsc = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const L = [];
L.push('# Content migration report', '');
L.push('Generated by `node scripts/migrate/migrate.mjs` (re-running overwrites this file and every `.mdoc` it writes).', '');
L.push(`Source: \`${SRC}\``, '');
L.push('## Counts', '');
L.push('| Collection | Files |', '|---|---|');
for (const c of ['treatments', 'collections', 'posts', 'guides']) L.push(`| ${c} | ${counts[c] || 0} |`);
L.push(`| **total** | **${written.length}** |`, '');
L.push(`Treatments = every source page whose JSON-LD page node is \`MedicalWebPage\`: ${treatmentSlugs.length} pages (the brief estimated 30). Collections = \`CollectionPage\` pages except blog.html and treatments.html.`, '');
L.push(`Validation: ${errors.length ? `**${errors.length} error(s)**` : 'all files passed'} (YAML parse + exact value round-trip, zod mirror of \`src/content.config.ts\` in strict mode, relationship slugs resolve, Markdoc parse/validate + block-by-block text round-trip against the source, image files exist in \`public/\`, no \`.html\` or old-host strings).`, '');
if (errors.length) {
  L.push('### Errors', '');
  for (const e of errors) L.push('- ' + e.replace(/\n/g, '\n  '));
  L.push('');
}

L.push('## Placeholders (need a real value)', '');
L.push('| File | Field | Value | Why |', '|---|---|---|---|');
for (const s of POSTS) L.push(`| posts/${s}.mdoc | publishedDate | ${POST_DATES[s]} | PLACEHOLDER: source pages have no date; chosen so newest-first order = blog.html card order (${blogCardOrder.join(' > ')}) |`);
L.push('| posts/*.mdoc | author | Dr. Navdeep Sandhu (the schema default, written explicitly) | source posts name no author and the source BlogPosting node has no author; confirm before it is emitted in JSON-LD |', '');

L.push(`## Truncated meta descriptions (${truncated.length})`, '');
L.push('These `description` values are the source meta descriptions verbatim and end with the ellipsis character "…". They were not fixed. The full intro is shown so you can write a complete description (Keystatic limits the field to 160 characters).', '');
for (const [c, s, e] of truncated) {
  L.push(`### ${c}/${s}`, '');
  L.push(`- description (${e.fm.description.length} chars): ${e.fm.description}`);
  L.push(`- intro (${e.fm.intro.length} chars): ${e.fm.intro}`);
  const prefix = e.fm.intro.startsWith(e.fm.description.slice(0, -1).trimEnd());
  if (!prefix) L.push('- note: the description is NOT a prefix of the intro');
  L.push('');
}
if (descLong.length) {
  L.push('### Descriptions over the Keystatic 160-character limit', '');
  for (const d of descLong) L.push(`- ${d.coll}/${d.slug}: ${d.len} chars`);
  L.push('');
}

L.push('## Collection membership', '');
L.push('Derived from the `.index-row` links on each collection page (order = row position). Collection `order` = position in the treatments.html directory.', '');
L.push('| Collection (order) | # | Treatment | teaser set? |', '|---|---|---|---|');
for (const [c, e] of Object.entries(collections).sort((a, b) => a[1].fm.order - b[1].fm.order)) {
  const members = Object.entries(treatments)
    .filter(([, t]) => t.fm.collection === c)
    .sort((a, b) => a[1].fm.order - b[1].fm.order);
  for (const [s, t] of members) L.push(`| ${c} (${e.fm.order}) | ${t.fm.order} | ${s} | ${t.fm.teaser ? 'yes' : 'no'} |`);
}
const orphan = Object.keys(treatments).filter((s) => !treatments[s].fm.collection);
if (orphan.length) L.push('', `Treatments with no collection: ${orphan.join(', ')}`);
L.push('');
const teaserKinds = Object.values(treatments).filter((t) => t.fm.teaser);
const teaserPrefix = teaserKinds.filter((t) => t.fm.teaser.endsWith('…') && t.fm.intro.startsWith(t.fm.teaser.slice(0, -1).trimEnd()));
L.push(`Teasers: ${teaserKinds.length} treatments have a \`teaser\` (the index-row text differs from the intro). ${teaserPrefix.length} of them are the intro cut at a word boundary + "…" (the source's own truncation, roughly 200 characters). ${teaserKinds.length - teaserPrefix.length} are different text. Because they are pure truncations, you could clear every \`teaser\` and let the collection layout truncate the intro instead; they were kept so the output matches the source exactly. The catch: a teaser goes stale if someone edits the intro but not the teaser.`, '');

L.push('## Posts and guides: relationships and breadcrumbs', '');
const relList = (r) => r.map((x) => `${mdEsc(x.label)} -> ${x.href}`).join('; ') || '(none)';
L.push('`related` holds the exact source link labels and targets of the "Related patient guides" (posts) / "Plan around your treatment" (guides) block.', '');
L.push('| Entry | category / parent | heroCta | related |', '|---|---|---|---|');
for (const [s, e] of Object.entries(posts)) L.push(`| posts/${s} | ${e.fm.category} | - | ${relList(e.fm.related)} |`);
for (const [s, e] of Object.entries(guides)) L.push(`| guides/${s} | ${e.fm.parentLabel ? `${e.fm.parentLabel} -> ${e.fm.parentHref}` : '(none: Home only)'} | ${e.fm.heroCta} | ${relList(e.fm.related)} |`);
L.push('', 'og:type in the source: treatments and posts `article`, guides and collections `website` (deviations are listed under Anomalies).');
L.push('');

const seoSet = allEntries.filter(([, , e]) => e.fm.seoTitle);
L.push('## seoTitle', '');
L.push('Default `<title>` patterns found in the source (seoTitle is omitted when the source matches):', '');
L.push('- treatments: `${title} | Treatment guide | REVIND Aesthetics` (JSON-LD page name `${title} | Treatment guide`)');
L.push('- collections: `${title} treatments and consultations | REVIND Aesthetics` (JSON-LD page name and the last breadcrumb are the same without ` | REVIND Aesthetics`)');
L.push('- posts and guides: `${title} | REVIND Aesthetics` (JSON-LD page name = title)', '');
L.push('Where the source differs, `seoTitle` holds the FULL source `<title>` text (layouts should use it verbatim and strip ` | REVIND Aesthetics` for the JSON-LD name/breadcrumb):', '');
for (const [c, s, e] of seoSet) L.push(`- ${c}/${s}: "${e.fm.seoTitle}" (H1 "${e.fm.title}")`);
if (!seoSet.length) L.push('- none');
L.push('');

L.push('## Text or data the schema cannot represent', '');
if (!unrepresented.length) L.push('- none');
const groupedLost = {};
for (const u of unrepresented) (groupedLost[u.what] ||= []).push(u);
for (const [what, list] of Object.entries(groupedLost)) {
  L.push(`### ${what}`, '');
  for (const u of list) L.push(`- **${u.page}**: ${mdEsc(u.text)}`);
  L.push('');
}

L.push('## Other source facts for the layout / page owners', '');
for (const x of extra) L.push('- ' + x);
for (const [s, e] of Object.entries(guides)) {
  if (!e.seq.includes('div.reader section.reading')) L.push(`- guides/${s}: main sequence is \`${e.seq}\``);
}
L.push('- guides: the "Plan around your treatment" block (`section.reading` with `.route-links`) sits after `.reader` and before `.travel-line`; on posts the same position holds "Related patient guides".');
L.push("- Keystatic: every markdoc field has `options.image` = `{ directory: 'public/images', publicPath: '/images/' }`, so body images are stored as `/images/x.webp` (the same form the migration writes).");
L.push('');

L.push('## Anomalies (structural, informational)', '');
if (!anomalies.length) L.push('- none');
for (const a of anomalies) L.push(`- **${a.page}**: ${mdEsc(a.msg)}`);
L.push('');

fs.writeFileSync(path.join(HERE, 'REPORT.md'), L.join('\n'), 'utf8');
console.log(`wrote ${written.length} files:`, counts);
console.log(`errors: ${errors.length}, anomalies: ${anomalies.length}, unrepresented: ${unrepresented.length}`);
for (const e of errors) console.log('ERROR', e);
process.exitCode = errors.length ? 1 : 0;
