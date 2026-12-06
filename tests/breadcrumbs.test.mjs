import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from '../scripts/breadcrumbs-snapshot.mjs';

const dir = 'content/breadcrumbs';
const trails = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => ({ file: f, ...JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) }));

test('Breadcrumbs trails are well formed and crumb ids mean the same thing everywhere', () => {
  assert.ok(trails.some(t => t.handle === 'cale' && !t.sample), 'Cale has the home trail');
  const global = new Map();
  for (const t of trails) {
    assert.equal(`${t.handle}.json`, t.file, 'file name matches handle');
    const ids = new Set();
    for (const n of t.nodes) {
      assert.match(n.id, /^[a-z0-9-]+$/);
      assert.ok(!ids.has(n.id), `${t.handle}: duplicate ${n.id}`);
      ids.add(n.id);
      if (n.feed) assert.match(n.feed, /^https:\/\//, `${n.id} feed is https`);
      const seen = global.get(n.id);
      if (seen) assert.equal(seen, n.feed ?? '', `${n.id} has one feed across trails`);
      else global.set(n.id, n.feed ?? '');
    }
    for (const [a, b, rel] of t.edges) {
      assert.ok(ids.has(a) && ids.has(b), `${t.handle}: edge ${a} → ${b} names known crumbs`);
      assert.ok(rel, 'edge has a relation');
    }
  }
});

test('the snapshot parser keeps http(s) links and plain text only', () => {
  const rss = '<rss><channel><item><title>A &amp; B</title><link>https://example.com/a</link><description>&lt;p&gt;Hi &lt;script&gt;x&lt;/script&gt;&lt;/p&gt;</description><pubDate>Fri, 04 Dec 2026 09:00:00 GMT</pubDate></item><item><title>Bad</title><link>javascript:alert(1)</link></item></channel></rss>';
  const items = parse(rss, 'src');
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'A & B');
  assert.doesNotMatch(items[0].summary, /</);
  assert.equal(items[0].published, '2026-12-04T09:00:00.000Z');
  const atom = '<feed><entry><title>T</title><link rel="alternate" href="https://example.com/t"/><updated>2026-12-05T10:00:00Z</updated></entry></feed>';
  assert.equal(parse(atom, 's')[0].url, 'https://example.com/t');
});
