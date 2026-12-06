// Bulletin data shared by the editor, the public view and the tests.
// Plain TypeScript with no imports, so Node can load it directly in tests.

export const TONES = ['paper', 'sand', 'mist', 'sage', 'blush'] as const;
export type Tone = (typeof TONES)[number];

export const MEDIA_PREFIX = '/api/bulletin/media/';

/** One item of the public slice, as the Worker stores and serves it. */
export interface PublicItem {
  id: string;
  kind: 'note' | 'message' | 'image';
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  title?: string;
  text?: string;
  tone?: string;
  src?: string;
  caption?: string;
}

/** The parts of a tldraw shape record this module reads. */
export interface ShapeLike {
  id: string;
  type: string;
  x: number;
  y: number;
  rotation: number;
  parentId: string;
  meta: Record<string, unknown>;
  props: Record<string, unknown>;
}

export interface AssetLike {
  id: string;
  props: { src?: string | null };
}

export const isPublic = (shape: { meta: Record<string, unknown> }) => shape.meta?.public === true;

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/**
 * Build the public slice from the shapes marked public. Only top-level notes,
 * messages and uploaded images are shared; everything else stays private.
 */
export function publicItemsFrom(shapes: ShapeLike[], assets: AssetLike[]): PublicItem[] {
  const assetSrc = new Map(assets.map(a => [a.id, a.props.src ?? '']));
  const items: PublicItem[] = [];
  for (const s of shapes) {
    if (!isPublic(s) || !s.parentId.startsWith('page:')) continue;
    const base = { id: s.id, x: s.x, y: s.y, w: Number(s.props.w), h: Number(s.props.h), rotation: s.rotation };
    if (s.type === 'bulletin-note') {
      items.push({ ...base, kind: 'note', title: str(s.props.title), text: str(s.props.body), tone: str(s.props.tone) });
    } else if (s.type === 'bulletin-message') {
      items.push({ ...base, kind: 'message', text: str(s.props.text), tone: str(s.props.tone) });
    } else if (s.type === 'image') {
      const src = assetSrc.get(str(s.props.assetId)) ?? '';
      if (!src.startsWith(MEDIA_PREFIX)) continue;
      items.push({ ...base, kind: 'image', src, caption: str(s.props.altText) });
    }
  }
  return items;
}

/** A note body is plain text; lines starting "[ ] " or "[x] " are checklist items. */
export type NoteLine = { kind: 'text'; text: string } | { kind: 'check'; text: string; done: boolean };

export function parseNote(body: string): NoteLine[] {
  return body.split('\n').map(line => {
    const m = /^\s*\[( |x|X)\]\s?(.*)$/.exec(line);
    return m ? { kind: 'check', done: m[1] !== ' ', text: m[2] } : { kind: 'text', text: line };
  });
}

export function toggleNoteLine(body: string, index: number): string {
  const lines = body.split('\n');
  const line = lines[index] ?? '';
  lines[index] = /^\s*\[ \]/.test(line) ? line.replace('[ ]', '[x]') : line.replace(/\[(x|X)\]/, '[ ]');
  return lines.join('\n');
}

/** Today's message: one dated for today if any, otherwise a stable pick for the day. */
export function messageForDay<T extends { id: string; props: { text?: unknown; date?: unknown } }>(messages: T[], day: string): T | undefined {
  const usable = messages.filter(m => str(m.props.text).trim());
  if (!usable.length) return undefined;
  const dated = usable.find(m => str(m.props.date) === day);
  if (dated) return dated;
  const sorted = [...usable].sort((a, b) => a.id.localeCompare(b.id));
  let hash = 0;
  for (const ch of day) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return sorted[hash % sorted.length];
}

export function localDay(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
