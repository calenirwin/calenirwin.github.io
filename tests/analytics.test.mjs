import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classify, startAnalytics } from '../public/portfolio/analytics.js';
const catalog = JSON.parse(readFileSync(new URL('../src/lib/appearance.json', import.meta.url)));
function harness({ gpc = false, dnt, origin = 'https://calenirwin.com', config = { events: true }, hash = '' } = {}) {
  const events = [], scripts = [], winHandlers = {}, docHandlers = {};
  let time = 0;
  const initial = classify('/', hash);
  const doc = { documentElement: { dataset: { analyticsRoute: initial?.section } }, visibilityState: 'visible', addEventListener: (k, f) => docHandlers[k] = f,
    getElementById: () => ({ textContent: JSON.stringify(catalog) }), querySelector: () => scripts[0],
    createElement: () => ({ dataset: {} }), head: { append: s => scripts.push(s) } };
  const win = { location: { origin, pathname: '/', hash }, navigator: { globalPrivacyControl: gpc, doNotTrack: dnt },
    performance: { now: () => time }, addEventListener: (k,f) => winHandlers[k] = f, setInterval: f => winHandlers.timer = f,
    fetch: (url, options) => { events.push({ url, data: JSON.parse(options.body), options }); return Promise.resolve(); } };
  startAnalytics(win, doc, config);
  const start = () => { delete doc.documentElement.dataset.analyticsRoute; winHandlers['portfolio:route-start'](); };
  const commit = section => { doc.documentElement.dataset.analyticsRoute = section; winHandlers['portfolio:route-ready'](); };
  return { events, scripts, win, doc, winHandlers, docHandlers, time: t => time = t, start, commit };
}
test('canonical paths and hash routes share the same bounded dimensions', () => {
  for (const [path, hash] of [['/projects/glatisant/', ''], ['/', '#projects/composable-engineering']]) {
    assert.deepEqual(classify(path, hash), { section: 'projects' });
  }
  assert.deepEqual(classify('/', '#about/resume'), { section: 'about' });
  assert.deepEqual(classify('/cv/', ''), { section: 'about' });
  assert.equal(classify('/', '#library/listen'), null);
  assert.equal(classify('/library/', ''), null);
  assert.deepEqual(classify('/blog/a-private-slug/', ''), { section: 'writing' });
  assert.deepEqual(classify('/', '#projects/unknown'), { section: 'projects' });
  assert.equal(classify('/user/data/', ''), null);
});
test('privacy preferences and preview hosts suppress all collection', () => {
  for (const o of [{ gpc: true }, { dnt: '1' }, { origin: 'https://calenirwin.calen-irwin.workers.dev' }]) {
    const h = harness({ ...o, config: { events: true, rumToken: 'a'.repeat(32) } });
    assert.deepEqual(h.events, []); assert.deepEqual(h.scripts, []);
  }
  const h = harness({ config: { events: false, rumToken: 'not-a-public-site-token' } });
  assert.deepEqual(h.events, []); assert.deepEqual(h.scripts, []);
});
test('hash navigation, hidden time, appearance, and CV clicks are counted without identifiers', () => {
  const h = harness();
  assert.deepEqual(h.events.map(x => x.data), [{ event: 'section_view', section: 'home' }]);
  h.time(5000); h.start(); h.win.location.hash = '#projects/glatisant'; h.commit('projects');
  h.winHandlers['portfolio:route-ready'](); // duplicate route never double-counts
  h.time(8000); h.doc.visibilityState = 'hidden'; h.docHandlers.visibilitychange();
  h.time(108000); h.doc.visibilityState = 'visible'; h.docHandlers.visibilitychange();
  h.time(110000); h.start(); h.win.location.hash = '#about/resume'; h.commit('about');
  h.winHandlers['portfolio:appearance']({ detail: { source: 'selection', changed: { theme: 'dusk', font: '<email>', extra: 'private' } } });
  h.docHandlers.click({ target: { closest: () => true } });
  assert.deepEqual(h.events.map(x => x.data), [
    { event: 'section_view', section: 'home' },
    { event: 'active_time', section: 'home', seconds: 5 },
    { event: 'section_view', section: 'projects' },
    { event: 'active_time', section: 'projects', seconds: 3 },
    { event: 'active_time', section: 'projects', seconds: 2 },
    { event: 'section_view', section: 'about' },
    { event: 'appearance_theme', section: 'about', detail: 'dusk' },
    { event: 'cv_click', section: 'about' },
  ]);
  for (const x of h.events) {
    assert.equal(x.options.credentials, 'omit'); assert.equal(x.options.referrerPolicy, 'no-referrer');
    assert.equal(x.options.keepalive, true); assert.equal(x.options.headers['Content-Type'], 'text/plain');
    assert.ok(Object.keys(x.data).every(k => ['event', 'section', 'detail', 'seconds'].includes(k)));
  }
});
test('Web Analytics script is independently optional and never added twice', () => {
  const h = harness({config:{ events:false, rumToken:'a'.repeat(32) }});
  assert.equal(h.scripts.length, 1); assert.equal(h.events.length, 0);
  startAnalytics(h.win,h.doc,{events:false,rumToken:'a'.repeat(32)});
  assert.equal(h.scripts.length, 1);
});

test('only uncancelled outgoing clicks on known project tiles count as opens', () => {
  const h = harness({hash:'#projects/dumb-gull'});
  const press = (project, defaultPrevented = false) => h.docHandlers.click({
    target: { closest: () => ({ dataset: { project } }) }, defaultPrevented,
  });
  press('glatisant', true);
  press('https://example.com/private');
  press('pellinore');
  press('__proto__');
  press('dumb-gull');
  h.start(); h.win.location.hash = '#projects/glatisant';
  press('glatisant'); // A stale tile during a route transition.
  h.commit('projects');
  press('glatisant');
  h.start(); h.win.location.hash = '#projects'; h.commit('projects');
  press('composable-engineering');
  assert.deepEqual(h.events.map(x => x.data), [
    {event:'section_view',section:'projects'},
    {event:'project_open',section:'projects',detail:'dumb-gull'},
    {event:'project_open',section:'projects',detail:'glatisant'},
    {event:'project_open',section:'projects',detail:'composable-engineering'},
  ]);
});

test('pending or canceled routes and random choices do not inflate preferences or opens', () => {
  const h = harness();
  h.time(2000); h.start(); h.win.location.hash='#projects/dumb-gull';
  assert.equal(h.winHandlers.hashchange, undefined);
  h.time(12000); h.start(); h.win.location.hash='#projects/glatisant';
  h.time(20000); h.commit('projects');
  h.winHandlers['portfolio:appearance']({detail:{source:'roll',changed:{theme:'quest',font:'arcade'}}});
  h.winHandlers['portfolio:appearance']({detail:{source:'reset',changed:{theme:'dusk'}}});
  h.winHandlers['portfolio:appearance']({detail:{source:'preview',changed:{font:'arcade'}}});
  h.winHandlers['portfolio:appearance']({detail:{source:'selection',changed:{font:'arcade'}}});
  assert.deepEqual(h.events.map(x=>x.data),[
    {event:'section_view',section:'home'}, {event:'active_time',section:'home',seconds:2},
    {event:'section_view',section:'projects'},
    {event:'appearance_roll',section:'projects'}, {event:'appearance_reset',section:'projects'},
    {event:'appearance_font',section:'projects',detail:'arcade'}
  ]);
});
