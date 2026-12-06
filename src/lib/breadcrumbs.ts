// Breadcrumbs: shared types and pure helpers used at build time and in the island.
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';

export type Kind = 'topic' | 'person' | 'source' | 'paper';
export interface Crumb { id: string; kind: Kind; label: string; note?: string; url?: string; feed?: string }
export type Edge = [from: string, to: string, relation: string];
export interface Trail { handle: string; name: string; blurb?: string; sample?: boolean; nodes: Crumb[]; edges: Edge[] }
export interface Item { source: string; title: string; url: string; published?: string; summary?: string }
export interface Placed extends Crumb { x: number; y: number }

export const WIDTH = 780;
export const HEIGHT = 540;
export const KIND_LABEL: Record<Kind, string> = { topic: 'Topic', person: 'Person', source: 'Publication', paper: 'Research' };
export const radius = (kind: Kind) => (kind === 'topic' ? 13 : 7);

type SimNode = Crumb & SimulationNodeDatum;

/** Lays a trail out with a force simulation. Deterministic: same trail, same picture. */
export function layout(trail: Pick<Trail, 'nodes' | 'edges'>, width = WIDTH, height = HEIGHT): Placed[] {
  const nodes: SimNode[] = trail.nodes.map((n, i) => {
    // Seed on a golden-angle spiral, topics nearer the middle.
    const r = (n.kind === 'topic' ? 60 : 180) + 12 * Math.sqrt(i);
    const a = i * 2.39996;
    return { ...n, x: width / 2 + r * Math.cos(a), y: height / 2 + r * Math.sin(a) };
  });
  const ids = new Set(nodes.map(n => n.id));
  const links: SimulationLinkDatum<SimNode>[] = trail.edges.filter(([a, b]) => ids.has(a) && ids.has(b)).map(([source, target]) => ({ source, target }));
  const sim = forceSimulation(nodes)
    .force('link', forceLink<SimNode, SimulationLinkDatum<SimNode>>(links).id(d => d.id).distance(l => ((l.source as SimNode).kind === 'topic' && (l.target as SimNode).kind === 'topic' ? 150 : 92)).strength(0.6))
    .force('charge', forceManyBody<SimNode>().strength(d => (d.kind === 'topic' ? -520 : -240)))
    .force('collide', forceCollide<SimNode>(d => radius(d.kind) + (trail.nodes.length > 18 ? 44 : 34)))
    .force('x', forceX(width / 2).strength(0.03))
    .force('y', forceY(height / 2).strength(0.08))
    .force('center', forceCenter(width / 2, height / 2))
    .stop();
  for (let i = 0; i < 400; i++) sim.tick();
  return fit(nodes.map(({ x = 0, y = 0, vx, vy, index, fx, fy, ...n }) => ({ ...(n as Crumb), x, y })), width, height);
}

/** Scales positions into the viewBox with room for labels. */
export function fit(nodes: Placed[], width = WIDTH, height = HEIGHT, pad = 80): Placed[] {
  if (!nodes.length) return nodes;
  const xs = nodes.map(n => n.x), ys = nodes.map(n => n.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // Fill the frame on each axis: a force layout has no meaningful aspect ratio, and labels need width.
  const sx = Math.min((width - pad * 2) / Math.max(x1 - x0, 1), 2.4);
  const sy = Math.min((height - pad * 2) / Math.max(y1 - y0, 1), 2.4);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return nodes.map(n => ({ ...n, x: Math.round(width / 2 + (n.x - cx) * sx), y: Math.round(height / 2 + (n.y - cy) * sy) }));
}

export function neighbours(edges: Edge[], id: string): Set<string> {
  const out = new Set<string>();
  for (const [a, b] of edges) { if (a === id) out.add(b); if (b === id) out.add(a); }
  return out;
}

/** Feeds that belong to a crumb: itself, or anything within two steps of a topic. */
export function feedsFor(trail: Pick<Trail, 'nodes' | 'edges'>, id: string | null): Set<string> {
  const byId = new Map(trail.nodes.map(n => [n.id, n]));
  if (!id) return new Set(trail.nodes.flatMap(n => (n.feed ? [n.id] : [])));
  const seen = new Set([id]);
  let frontier = [id];
  const depth = byId.get(id)?.kind === 'topic' ? 2 : 0;
  for (let d = 0; d < depth; d++) {
    frontier = frontier.flatMap(f => [...neighbours(trail.edges, f)].filter(n => !seen.has(n)));
    frontier.forEach(n => seen.add(n));
  }
  return new Set([...seen].filter(n => byId.get(n)?.feed));
}

/** Chronological, newest first, no ranking. */
export function timeline(items: Item[], sources: Set<string>, limit = 40): Item[] {
  const seen = new Set<string>();
  return items
    .filter(i => sources.has(i.source) && !seen.has(i.url) && seen.add(i.url))
    .sort((a, b) => (b.published ?? '').localeCompare(a.published ?? ''))
    .slice(0, limit);
}

/** "Take this branch": a crumb, its neighbours, and the edges between them. */
export function branch(trail: Pick<Trail, 'nodes' | 'edges'>, id: string): Pick<Trail, 'nodes' | 'edges'> {
  const keep = new Set([id, ...neighbours(trail.edges, id)]);
  return { nodes: trail.nodes.filter(n => keep.has(n.id)), edges: trail.edges.filter(([a, b]) => keep.has(a) && keep.has(b)) };
}

export function merge(into: Pick<Trail, 'nodes' | 'edges'>, add: Pick<Trail, 'nodes' | 'edges'>): Pick<Trail, 'nodes' | 'edges'> {
  const ids = new Set(into.nodes.map(n => n.id));
  const key = (e: Edge) => e.join('|');
  const edges = new Set(into.edges.map(key));
  return {
    nodes: [...into.nodes, ...add.nodes.filter(n => !ids.has(n.id))],
    edges: [...into.edges, ...add.edges.filter(e => !edges.has(key(e)))],
  };
}

/** Groups items under quiet day headings. Absolute dates, so server and browser agree. */
export function byDay(items: Item[]): [string, Item[]][] {
  const fmt = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const d = item.published ? new Date(item.published) : null;
    const k = !d || isNaN(+d) ? 'Undated' : fmt.format(d);
    groups.set(k, [...(groups.get(k) ?? []), item]);
  }
  return [...groups];
}

/** A curved edge path between two points. */
export function edgePath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y;
  return `M${a.x},${a.y} Q${mx - dy * 0.12},${my + dx * 0.12} ${b.x},${b.y}`;
}
