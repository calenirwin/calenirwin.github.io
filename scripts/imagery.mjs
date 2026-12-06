// Bakes the image world (docs/IMAGERY.md): downloads each plate in
// content/imagery/world.json from Unsplash, maps it to an Albion duotone with a
// fine grain, and writes small AVIF/WebP files plus content/imagery/credits.json.
// Incremental: a plate whose photo id is already baked is skipped. Run with --force
// to re-bake everything after changing the treatment.
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const root = new URL('../', import.meta.url);
const OUT = new URL('public/images/world/', root);
const WORLD = new URL('content/imagery/world.json', root);
const CREDITS = new URL('content/imagery/credits.json', root);
const force = process.argv.includes('--force');

// Albion colour roles (src/styles/tokens.css).
const DEEP = [0x05, 0x2d, 0x46];
const TONES = { night: [0xa4, 0xd9, 0xe5], day: [0xdc, 0xd3, 0xbc] };
const W = 1600, H = 1000;
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; site-imagery-bake/1.0)' };


const exists = (u) => access(u).then(() => true, () => false);
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"');

/** The photographer, from the photo page. Free photos only: Unsplash+ is refused. */
async function photographer(id) {
  const res = await fetch(`https://unsplash.com/photos/${id}`, { headers: UA });
  if (!res.ok) throw new Error(`photo page ${res.status}`);
  const html = await res.text();
  if (/Unsplash\+/.test(html.match(/<title>[^<]*<\/title>/)?.[0] ?? '')) throw new Error('Unsplash+ photo; pick a free one');
  const m = html.match(/ by ([^"(<]+?) \(@([\w.-]+)\)/) ?? html.match(/Photo by ([^"<]+?) on Unsplash/);
  return m ? { name: decode(m[1].trim()), username: m[2] ?? null } : { name: null, username: null };
}

/** The photo at a sensible size, through Unsplash's download endpoint (which counts the download). */
async function download(id) {
  const res = await fetch(`https://unsplash.com/photos/${id}/download`, { headers: UA, redirect: 'manual' });
  const to = res.headers.get('location');
  if (!to) throw new Error(`download ${res.status}`);
  const url = new URL(to);
  url.searchParams.delete('force');
  url.searchParams.set('w', '2000');
  url.searchParams.set('fm', 'jpg');
  url.searchParams.set('q', '85');
  const img = await fetch(url, { headers: UA });
  if (!img.ok || !img.headers.get('content-type')?.startsWith('image/')) throw new Error(`image ${img.status}`);
  return Buffer.from(await img.arrayBuffer());
}

function prng(seed) {
  let a = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Greyscale → soft S-curve → deep-to-light duotone → grain strongest in the mid-tones. */
export async function treat(input, tone, seed) {
  const light = TONES[tone] ?? TONES.night;
  const { data, info } = await sharp(input)
    .rotate()
    .resize(W, H, { fit: 'cover', position: sharp.strategy.attention })
    .greyscale()
    .normalise({ lower: 2, upper: 98 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rand = prng(seed);
  const ch = info.channels;
  const out = Buffer.alloc(info.width * info.height * 3);
  for (let i = 0, o = 0; i < data.length; i += ch, o += 3) {
    const t0 = data[i] / 255;
    const t = 0.65 * t0 + 0.35 * t0 * t0 * (3 - 2 * t0);
    const grain = (rand() - 0.5) * 22 * (0.35 + 2.6 * t * (1 - t));
    for (let c = 0; c < 3; c++) out[o + c] = Math.max(0, Math.min(255, Math.round(DEEP[c] + (light[c] - DEEP[c]) * t + grain)));
  }
  const raw = { raw: { width: info.width, height: info.height, channels: 3 } };
  return {
    large: await sharp(out, raw).avif({ quality: 52, effort: 6 }).toBuffer(),
    small: await sharp(out, raw).resize(800).avif({ quality: 50, effort: 6 }).toBuffer(),
    fallback: await sharp(out, raw).resize(800).webp({ quality: 72 }).toBuffer(),
  };
}

async function bake() {
const world = JSON.parse(await readFile(WORLD, 'utf8'));
const credits = await readFile(CREDITS, 'utf8').then(JSON.parse, () => ({}));
await mkdir(OUT, { recursive: true });
let failed = 0;
for (const plate of world.plates) {
  const done = credits[plate.id]?.unsplash === plate.unsplash && (await exists(new URL(`${plate.id}-1600.avif`, OUT)));
  if (done && !force) { console.log(`= ${plate.id}`); continue; }
  try {
    const who = await photographer(plate.unsplash);
    const files = await treat(await download(plate.unsplash), plate.tone, plate.id);
    await writeFile(new URL(`${plate.id}-1600.avif`, OUT), files.large);
    await writeFile(new URL(`${plate.id}-800.avif`, OUT), files.small);
    await writeFile(new URL(`${plate.id}-800.webp`, OUT), files.fallback);
    credits[plate.id] = { unsplash: plate.unsplash, photographer: who.name, username: who.username };
    console.log(`+ ${plate.id}: ${who.name ?? 'unknown'} (${[files.large, files.small, files.fallback].map(b => `${Math.round(b.length / 1024)}KB`).join(', ')})`);
  } catch (e) {
    failed++;
    console.warn(`! ${plate.id} (${plate.unsplash}): ${e.message}`);
  }
}
// Drop credits for plates no longer in the manifest.
for (const id of Object.keys(credits)) if (!world.plates.some(p => p.id === id)) delete credits[id];
await writeFile(CREDITS, JSON.stringify(credits, null, 2) + '\n');
if (failed) { console.warn(`${failed} plate(s) not baked; they render as generated gradients.`); process.exitCode = 1; }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await bake();
