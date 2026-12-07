// Every crumb with a feed, by id: the Worker's allow-list of feeds it may fetch.
import { trails } from '../../lib/breadcrumbs-data';

export async function GET() {
  const feeds: Record<string, { feed: string; label: string }> = {};
  for (const t of await trails()) for (const n of t.nodes) if (n.feed) feeds[n.id] = { feed: n.feed, label: n.label };
  return new Response(JSON.stringify({ feeds }), { headers: { 'content-type': 'application/json' } });
}
