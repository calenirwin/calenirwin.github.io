import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const world = JSON.parse(await readFile(new URL('../content/imagery/world.json', import.meta.url), 'utf8'));
const trail = JSON.parse(await readFile(new URL('../content/breadcrumbs/cale.json', import.meta.url), 'utf8'));

test('every mapped crumb and trail points at a real plate', () => {
  const ids = new Set(world.plates.map(p => p.id));
  assert.equal(ids.size, world.plates.length, 'plate ids are unique');
  for (const [crumb, plate] of Object.entries({ ...world.crumbs, ...world.trails })) assert.ok(ids.has(plate), `${crumb} → ${plate}`);
  for (const p of world.plates) {
    assert.match(p.unsplash, /^[\w-]{11}$/, `${p.id} has an Unsplash photo id`);
    assert.ok(['night', 'day'].includes(p.tone), `${p.id} tone`);
    assert.ok(p.alt && p.subject, `${p.id} alt and subject`);
  }
});

test('every topic in Cale\'s trail has a plate', () => {
  for (const n of trail.nodes.filter(n => n.kind === 'topic')) assert.ok(world.crumbs[n.id], `topic ${n.id} has no plate`);
});
