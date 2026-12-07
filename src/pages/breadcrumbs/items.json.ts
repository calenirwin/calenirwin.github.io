// The build-time feed snapshot for every trail, used by "Your trail" before the API answers.
import { allItems, snapshotAt } from '../../lib/breadcrumbs-data';

export function GET() {
  return new Response(JSON.stringify({ fetchedAt: snapshotAt, items: allItems }), { headers: { 'content-type': 'application/json' } });
}
