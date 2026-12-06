// Resolves the image world (docs/IMAGERY.md): looks up each plate in
// content/imagery/world.json through the official Unsplash API and records its
// hotlinkable image URL and photographer in content/imagery/credits.json. The
// duotone and grain are applied in the browser, so no image files are stored.
// Needs UNSPLASH_ACCESS_KEY (a free key from unsplash.com/developers).
// Incremental: plates already resolved are skipped; --force re-resolves all.
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const WORLD = new URL('content/imagery/world.json', root);
const CREDITS = new URL('content/imagery/credits.json', root);
const KEY = process.env.UNSPLASH_ACCESS_KEY;
const force = process.argv.includes('--force');

if (!KEY) {
  console.warn('UNSPLASH_ACCESS_KEY is not set (docs/IMAGERY.md); plates stay as generated gradients.');
  process.exit(0);
}

const world = JSON.parse(await readFile(WORLD, 'utf8'));
const credits = await readFile(CREDITS, 'utf8').then(JSON.parse, () => ({}));
let failed = 0;

for (const plate of world.plates) {
  if (!force && credits[plate.id]?.unsplash === plate.unsplash) { console.log(`= ${plate.id}`); continue; }
  try {
    const res = await fetch(`https://api.unsplash.com/photos/${plate.unsplash}`, { headers: { 'accept-version': 'v1', authorization: `Client-ID ${KEY}` } });
    if (!res.ok) throw new Error(`API ${res.status}`);
    const p = await res.json();
    if (p.premium || p.plus) throw new Error('Unsplash+ photo; pick a free one');
    if (!p.urls?.raw) throw new Error('no image url');
    credits[plate.id] = { unsplash: plate.unsplash, raw: p.urls.raw, color: p.color ?? null, photographer: p.user?.name ?? null, username: p.user?.username ?? null };
    console.log(`+ ${plate.id}: ${p.user?.name ?? 'unknown'}`);
  } catch (e) {
    failed++;
    console.warn(`! ${plate.id} (${plate.unsplash}): ${e.message}`);
  }
}
for (const id of Object.keys(credits)) if (!world.plates.some(p => p.id === id)) delete credits[id];
await writeFile(CREDITS, JSON.stringify(credits, null, 2) + '\n');
if (failed) { console.warn(`${failed} plate(s) not resolved; they render as generated gradients.`); process.exitCode = 1; }
