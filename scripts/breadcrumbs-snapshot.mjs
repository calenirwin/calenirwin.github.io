// Fetches every Breadcrumbs feed once and writes src/data/breadcrumbs-snapshot.json,
// so the static site ships a real feed even before the API Worker is deployed.
// Never fails the build: a feed that is down is skipped and reported.
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { XMLParser } from 'fast-xml-parser';

const PER_FEED = 8;
const dir = 'content/breadcrumbs';
const feeds = new Map();
for (const file of readdirSync(dir).filter(f => f.endsWith('.json'))) {
  for (const n of JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')).nodes) if (n.feed) feeds.set(n.id, n.feed);
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text', processEntities: true, htmlEntities: true });
const list = v => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const text = v => (typeof v === 'object' && v !== null ? v['#text'] ?? '' : v ?? '').toString();
export const plain = (html, max = 240) => {
  const s = text(html).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};
const date = v => { const d = new Date(text(v)); return isNaN(+d) ? undefined : d.toISOString(); };
const link = links => {
  for (const l of list(links)) {
    if (typeof l === 'string') return l;
    if (!l['@rel'] || l['@rel'] === 'alternate') return l['@href'];
  }
};

export function parse(xml, source) {
  const doc = parser.parse(xml);
  const entries = doc.feed ? list(doc.feed.entry) : list(doc.rss?.channel?.item ?? doc['rdf:RDF']?.item);
  return entries.slice(0, PER_FEED).flatMap(e => {
    const url = doc.feed ? link(e.link) : text(e.link) || text(e.guid);
    const title = plain(e.title, 200);
    if (!url || !/^https?:\/\//.test(url) || !title) return [];
    return [{ source, title, url, published: date(e.published ?? e.updated ?? e.pubDate ?? e['dc:date']), summary: plain(e.summary ?? e.description ?? e.content) || undefined }];
  });
}

async function fetchOne(id, url) {
  const res = await fetch(url, { headers: { 'user-agent': 'calenirwin.com Breadcrumbs (+https://calenirwin.com/breadcrumbs/)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parse(await res.text(), id);
}

// Older deployment workflows still invoke this command. Archived routes need no feeds.
if (existsSync('src/pages/breadcrumbs/index.astro') && import.meta.url === `file://${process.argv[1]}`) {
  const results = await Promise.allSettled([...feeds].map(([id, url]) => fetchOne(id, url)));
  const items = [];
  [...feeds].forEach(([id, url], i) => {
    const r = results[i];
    if (r.status === 'fulfilled') items.push(...r.value);
    console.log(`${r.status === 'fulfilled' ? `ok ${String(r.value.length).padStart(2)}` : 'skip '} ${id} ${r.status === 'rejected' ? `(${r.reason?.message ?? r.reason})` : ''}`);
  });
  mkdirSync('src/data', { recursive: true });
  writeFileSync('src/data/breadcrumbs-snapshot.json', JSON.stringify({ fetchedAt: new Date().toISOString(), items }));
  console.log(`Breadcrumbs snapshot: ${items.length} items from ${results.filter(r => r.status === 'fulfilled').length}/${feeds.size} feeds`);
}
