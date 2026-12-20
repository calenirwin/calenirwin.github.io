// Bulletin: the public slice and daily message logic, plus the build output.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { publicItemsFrom, parseNote, toggleNoteLine, messageForDay } from '../src/components/bulletin/model.ts';

const shape = (over) => ({ id: 'shape:a', type: 'bulletin-note', x: 10, y: 20, rotation: 0, parentId: 'page:page', meta: {}, props: { w: 280, h: 300, title: 'T', body: 'B', tone: 'sand' }, ...over });

test('only shapes marked public reach the public slice', () => {
  const items = publicItemsFrom(
    [
      shape({ id: 'shape:private' }),
      shape({ id: 'shape:note', meta: { public: true } }),
      shape({ id: 'shape:msg', type: 'bulletin-message', meta: { public: true }, props: { w: 420, h: 220, text: 'Keep going', date: '', tone: 'mist' } }),
      shape({ id: 'shape:img', type: 'image', meta: { public: true }, props: { w: 400, h: 300, assetId: 'asset:1', altText: 'Lake' } }),
      shape({ id: 'shape:ext', type: 'image', meta: { public: true }, props: { w: 400, h: 300, assetId: 'asset:2', altText: '' } }),
      shape({ id: 'shape:geo', type: 'geo', meta: { public: true } }),
      shape({ id: 'shape:child', meta: { public: true }, parentId: 'shape:frame' }),
    ],
    [
      { id: 'asset:1', props: { src: '/api/bulletin/media/abc.webp' } },
      { id: 'asset:2', props: { src: 'data:image/png;base64,AAAA' } },
    ],
  );
  assert.deepEqual(items.map(i => [i.id, i.kind]), [['shape:note', 'note'], ['shape:msg', 'message'], ['shape:img', 'image']]);
  assert.equal(items[0].text, 'B');
  assert.equal(items[2].src, '/api/bulletin/media/abc.webp');
  assert.equal(items[2].caption, 'Lake');
});

test('note checklists parse and toggle', () => {
  const body = 'Plan\n[ ] write\n[x] walk';
  assert.deepEqual(parseNote(body).map(l => l.kind === 'check' ? [l.text, l.done] : l.text), ['Plan', ['write', false], ['walk', true]]);
  assert.equal(toggleNoteLine(body, 1), 'Plan\n[x] write\n[x] walk');
  assert.equal(toggleNoteLine(body, 2), 'Plan\n[ ] write\n[ ] walk');
});

test('the daily message prefers one dated today and is stable within a day', () => {
  const m = (id, text, date = '') => ({ id, props: { text, date } });
  const messages = [m('shape:a', 'one'), m('shape:b', 'two'), m('shape:c', 'three', '2026-12-25'), m('shape:d', '  ')];
  assert.equal(messageForDay(messages, '2026-12-25').id, 'shape:c');
  const pick = messageForDay(messages, '2026-12-06');
  assert.equal(messageForDay([...messages].reverse(), '2026-12-06').id, pick.id);
  assert.notEqual(pick.id, 'shape:d');
  assert.equal(messageForDay([], '2026-12-06'), undefined);
});

test('the private bulletin page is not indexed and stays out of the sitemap', { skip: !existsSync('dist/bulletin/me/index.html') && 'run after a build' }, () => {
  assert.match(readFileSync('dist/bulletin/me/index.html', 'utf8'), /<meta name="robots" content="noindex, nofollow"/);
  const sitemap = readFileSync('dist/sitemap-0.xml', 'utf8');
  assert.doesNotMatch(sitemap, /\/bulletin\/me\//);
  assert.doesNotMatch(sitemap, /\/bulletin\/</);
});
