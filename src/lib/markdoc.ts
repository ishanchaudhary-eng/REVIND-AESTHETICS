import Markdoc, { type Node } from '@markdoc/markdoc';
import { rewriteHref } from './urls';
import { withImageDimensions } from './imageSize';

export interface BodySection {
  /** `section-N`, N counted from 1 across body H2s. */
  id: string;
  /** Plain text of the H2 (used for the TOC). */
  heading: string;
  /** Inner HTML of the `<section>` (H2 first, or the photo then the H2). */
  html: string;
  /** Photo-chapter image when an image paragraph sits directly before the H2. */
  photo?: { src: string; alt: string };
}

export interface TocEntry {
  href: string;
  label: string;
}

export interface RenderedBody {
  /** HTML for any content before the first H2 (normally empty). */
  lead: string;
  sections: BodySection[];
  toc: TocEntry[];
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Concatenated text content of a node (for headings / TOC labels). */
function nodeText(node: Node): string {
  let out = '';
  for (const child of node.walk()) {
    if (child.type === 'text' && typeof child.attributes.content === 'string') {
      out += child.attributes.content;
    } else if (child.type === 'softbreak') {
      out += ' ';
    }
  }
  return out.trim();
}

/** A paragraph whose only meaningful inline content is one image. */
function imageOf(node: Node | undefined): { src: string; alt: string } | undefined {
  if (!node || node.type !== 'paragraph') return undefined;
  const inline = node.children.length === 1 && node.children[0].type === 'inline' ? node.children[0] : undefined;
  if (!inline) return undefined;
  const parts = inline.children.filter(
    (c) => !(c.type === 'text' && String(c.attributes.content ?? '').trim() === '') && c.type !== 'softbreak',
  );
  if (parts.length !== 1 || parts[0].type !== 'image') return undefined;
  return { src: rewriteHref(String(parts[0].attributes.src ?? '')), alt: String(parts[0].attributes.alt ?? '') };
}

const isH2 = (node: Node | undefined) => node?.type === 'heading' && node.attributes.level === 2;

/** Render Markdoc nodes to HTML, rewriting legacy `.html` links. */
function renderNodes(nodes: Node[]): string {
  if (nodes.length === 0) return '';
  const html = Markdoc.renderers.html(Markdoc.transform(nodes));
  return withImageDimensions(
    html.replace(/\b(href|src)="([^"]*)"/g, (_m, attr: string, url: string) => `${attr}="${esc(rewriteHref(url.replace(/&amp;/g, '&')))}"`),
  );
}

/**
 * Render an entry body (Markdoc source) into `<section>` groups split at H2.
 * An image paragraph immediately before an H2 becomes that section's photo
 * (`class="photo-chapter"`, `<img loading="lazy">` first).
 */
export function renderBody(source: string | undefined): RenderedBody {
  const ast = Markdoc.parse(source ?? '');
  const errors = Markdoc.validate(ast).filter((e) => e.error.level === 'error' || e.error.level === 'critical');
  if (errors.length) {
    throw new Error(`Markdoc errors: ${errors.map((e) => `line ${e.lines.join('-')}: ${e.error.message}`).join('; ')}`);
  }

  const lead: Node[] = [];
  const groups: { heading: Node; nodes: Node[]; photo?: { src: string; alt: string } }[] = [];
  const top = ast.children;

  for (let i = 0; i < top.length; i++) {
    const node = top[i];
    const photo = imageOf(node);
    if (photo && isH2(top[i + 1])) {
      groups.push({ heading: top[i + 1], nodes: [top[i + 1]], photo });
      i++;
      continue;
    }
    if (isH2(node)) {
      groups.push({ heading: node, nodes: [node] });
      continue;
    }
    if (groups.length) groups[groups.length - 1].nodes.push(node);
    else lead.push(node);
  }

  const sections: BodySection[] = groups.map((g, idx) => {
    const id = `section-${idx + 1}`;
    const img = g.photo ? withImageDimensions(`<img src="${esc(g.photo.src)}" alt="${esc(g.photo.alt)}" loading="lazy">`) : '';
    return { id, heading: nodeText(g.heading), html: img + renderNodes(g.nodes), photo: g.photo };
  });

  return {
    lead: renderNodes(lead),
    sections,
    toc: sections.map((s) => ({ href: `#${s.id}`, label: s.heading })),
  };
}

/** Render a whole Markdoc body as plain HTML (no section splitting). */
export function renderPlain(source: string | undefined): string {
  return renderNodes(Markdoc.parse(source ?? '').children);
}

/** First image found anywhere in a Markdoc body. */
export function firstImage(source: string | undefined): { src: string; alt: string } | undefined {
  for (const node of Markdoc.parse(source ?? '').walk()) {
    if (node.type === 'image') {
      return { src: rewriteHref(String(node.attributes.src ?? '')), alt: String(node.attributes.alt ?? '') };
    }
  }
  return undefined;
}
