import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
const SRC = 'I:/TSI/Revind/REVIND_Aesthetics_Website';
const rows = [];
for (const f of fs.readdirSync(SRC).filter(f => f.endsWith('.html'))) {
  const $ = cheerio.load(fs.readFileSync(path.join(SRC, f), 'utf8'));
  const ld = JSON.parse($('script[type="application/ld+json"]').first().text() || '{"@graph":[]}');
  const types = ld['@graph'].map(n => n['@type']).filter(t => !['WebSite','MedicalClinic','BreadcrumbList'].includes(t)).join('+');
  const main = $('main');
  const secClasses = main.find('article > section').map((i, s) => ($(s).attr('class') || '-')).get().join(',');
  const inl = {};
  main.find('article p *').each((i, e) => { inl[e.tagName] = (inl[e.tagName] || 0) + 1; });
  main.find('article > section > *').each((i, e) => { inl['>' + e.tagName] = (inl['>' + e.tagName] || 0) + 1; });
  rows.push({ f, types, body: $('body').attr('class'), studyOrHero: main.children().first().attr('class'), top: main.children().map((i, e) => e.tagName + '.' + ($(e).attr('class') || '')).get().join(' '), secClasses, inl: JSON.stringify(inl) });
}
for (const r of rows) console.log(r.f, '|', r.types, '|', r.top, '\n   sec:', r.secClasses, '\n   inl:', r.inl);
