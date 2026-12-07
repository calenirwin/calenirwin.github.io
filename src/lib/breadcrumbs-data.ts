// Build-time data for Breadcrumbs pages: trails from content/breadcrumbs and an
// optional feed snapshot written by scripts/breadcrumbs-snapshot.mjs (gitignored).
import { getCollection } from 'astro:content';
import type { Item, Trail } from './breadcrumbs';

const snapshots = import.meta.glob<{ default: { fetchedAt: string; items: Item[] } }>('../data/breadcrumbs-snapshot.json', { eager: true });
const snapshot = Object.values(snapshots)[0]?.default ?? { fetchedAt: null, items: [] as Item[] };

export const OWNER = 'cale';
export const snapshotAt: string | null = snapshot.fetchedAt;
export const allItems: Item[] = snapshot.items;

export async function trails(): Promise<Trail[]> {
  const entries = await getCollection('breadcrumbs');
  return entries.map(e => e.data as Trail).sort((a, b) => Number(a.sample) - Number(b.sample) || a.name.localeCompare(b.name));
}

export const itemsFor = (trail: Trail) => {
  const ids = new Set(trail.nodes.filter(n => n.feed).map(n => n.id));
  return allItems.filter(i => ids.has(i.source));
};
