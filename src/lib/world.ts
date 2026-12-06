// The image world (docs/IMAGERY.md): duotone Unsplash plates for places and
// themes, and generated Go-board sigils for people. Pure helpers, used at build
// time and in islands.
import world from '../../content/imagery/world.json';
import credits from '../../content/imagery/credits.json';
import type { Crumb, Edge } from './breadcrumbs';

export type Tone = 'night' | 'day';
export interface Plate {
  id: string;
  tone: Tone;
  alt: string;
  subject: string;
  /** Set once `npm run imagery` has resolved the photo; otherwise the plate renders as a generated gradient. */
  photo: { src: string; srcset: string; photographer: string | null; profile: string | null; page: string } | null;
}

interface Manifest {
  plates: { id: string; unsplash: string; tone: string; alt: string; subject: string }[];
  trails: Record<string, string>;
  crumbs: Record<string, string>;
}
type Credit = { unsplash: string; raw: string; photographer: string | null; username: string | null };

const manifest = world as Manifest;
const resolved = credits as Record<string, Credit>;
// Unsplash asks for referral parameters on links back to it.
const REF = 'utm_source=calenirwin&utm_medium=referral';

function resolve(id: string): Plate | null {
  const p = manifest.plates.find(x => x.id === id);
  if (!p) return null;
  const c = resolved[p.id];
  // Hotlinked from Unsplash's image CDN, as its API guidelines require; it serves AVIF or WebP as supported.
  const at = (w: number) => { const u = new URL(c.raw); for (const [k, v] of Object.entries({ w: String(w), q: '70', auto: 'format', fit: 'crop', ar: '8:5', crop: 'entropy' })) u.searchParams.set(k, v); return u.href; };
  return {
    id: p.id,
    tone: p.tone === 'day' ? 'day' : 'night',
    alt: p.alt,
    subject: p.subject,
    photo: c?.raw && c.unsplash === p.unsplash ? {
      src: at(800),
      srcset: `${at(800)} 800w, ${at(1600)} 1600w`,
      photographer: c.photographer,
      profile: c.username ? `https://unsplash.com/@${c.username}?${REF}` : null,
      page: `https://unsplash.com/photos/${p.unsplash}?${REF}`,
    } : null,
  };
}

export const plates = (): Plate[] => manifest.plates.map(p => resolve(p.id)!);
export const trailPlate = (handle: string): Plate | null => (manifest.trails[handle] ? resolve(manifest.trails[handle]) : null);

/** A crumb's own plate, or the plate of the first mapped topic it touches. */
export function crumbPlate(trail: { nodes: Crumb[]; edges: Edge[] }, id: string): Plate | null {
  if (manifest.crumbs[id]) return resolve(manifest.crumbs[id]);
  const kind = new Map(trail.nodes.map(n => [n.id, n.kind]));
  for (const [a, b] of trail.edges) {
    const other = a === id ? b : b === id ? a : null;
    if (other && kind.get(other) === 'topic' && manifest.crumbs[other]) return resolve(manifest.crumbs[other]);
  }
  return null;
}

export const SIGIL_SIZE = 7;
export interface Stone { x: number; y: number; white: boolean }

/** FNV-1a, then a small PRNG: the same name always draws the same position. */
function rng(seed: string) {
  let a = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A person's sigil: a position on a 7×7 Go board, grown stone by stone from their
 * id. Black and white alternate, each new stone touching (or one step from) the
 * group, so the shapes read like real play rather than noise.
 */
export function sigil(id: string): Stone[] {
  const r = rng(id);
  const n = 6 + Math.floor(r() * 5);
  const mid = (SIGIL_SIZE - 1) / 2;
  const stones: Stone[] = [{ x: mid - 1 + Math.floor(r() * 3), y: mid - 1 + Math.floor(r() * 3), white: false }];
  const taken = new Set(stones.map(s => `${s.x},${s.y}`));
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [0, 2], [-2, 0], [0, -2]];
  for (let guard = 0; stones.length < n && guard < 400; guard++) {
    const from = stones[Math.floor(r() * stones.length)];
    const [dx, dy] = steps[Math.floor(r() * steps.length)];
    const x = from.x + dx, y = from.y + dy;
    if (x < 1 || y < 1 || x > SIGIL_SIZE - 2 || y > SIGIL_SIZE - 2 || taken.has(`${x},${y}`)) continue;
    taken.add(`${x},${y}`);
    stones.push({ x, y, white: stones.length % 2 === 1 });
  }
  return stones;
}
