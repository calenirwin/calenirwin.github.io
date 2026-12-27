// Only bounded, non identifying events. Keep this separate from the UI so it can
// be disabled without changing the portfolio. No cookies, IDs or raw URLs.
const ORIGIN = 'https://calenirwin.com';
const ENDPOINT = 'https://calenirwin.calen-irwin.workers.dev/api/analytics/event';
const projects = new Set(['glatisant', 'composable-engineering', 'dumb-gull']);
const axes = ['style', 'theme', 'font'];
export function classify(path, hash) {
  const parts = path.split('/').filter(Boolean);
  const route = parts.length ? parts : hash.slice(1).split('/').filter(Boolean);
  const [section = 'home'] = route;
  if (section === 'home') return { section: 'home' };
  if (section === 'about' || section === 'cv') return { section: 'about' };
  if (section === 'blog' || section === 'writing') return { section: 'writing' };
  if (section === 'projects') return { section: 'projects' };
  return null;
}
export function startAnalytics(win, doc, config) {
  if (win.location.origin !== ORIGIN || win.navigator.doNotTrack === '1' || win.navigator.globalPrivacyControl === true) return;
  if (config.rumToken && /^[a-f0-9]{32}$/i.test(config.rumToken) && !doc.querySelector('script[data-cf-beacon]')) {
    const beacon = doc.createElement('script');
    beacon.type = 'module';
    beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    beacon.dataset.cfBeacon = JSON.stringify({ token: config.rumToken });
    doc.head.append(beacon);
  }
  if (!config.events) return;
  let catalog;
  try { catalog = JSON.parse(doc.getElementById('appearance-options').textContent); } catch { return; }
  const allowed = Object.fromEntries([['style', catalog.art], ['theme', catalog.themes], ['font', catalog.fonts]].map(([axis, values]) => [axis, new Set(values.map(v => v.id))]));
  // Best-effort, credential-less transport. Do not impede navigation or retry a lost beacon.
  const send = (event, section, detail, seconds) => {
    try {
      void win.fetch(ENDPOINT, { method: 'POST', body: JSON.stringify({ event, section, detail, seconds }),
        headers: { 'Content-Type': 'text/plain' }, credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer' }).catch(() => {});
    } catch { /* Analytics must never interfere with the site. */ }
  };
  let route = null, began = null, mounted = false, visible = doc.visibilityState === 'visible';
  const now = () => win.performance.now();
  function flush() {
    if (began === null || !route) return;
    const seconds = Math.min(120, Math.floor((now() - began) / 1000));
    if (seconds > 0) send('active_time', route.section, undefined, seconds);
    began = visible && mounted ? now() : null;
  }
  const home = win.location.pathname === '/';
  function committedRoute() {
    if (!home) return classify(win.location.pathname, '');
    const { analyticsRoute: section } = doc.documentElement.dataset;
    if (!['home', 'about', 'projects', 'writing'].includes(section)) return null;
    return { section };
  }
  function pause() {
    flush();
    mounted = false;
    began = null;
  }
  function enter() {
    const next = committedRoute();
    if (next?.section === route?.section) {
      mounted = !!route;
      if (began === null && visible && mounted) began = now();
      return;
    }
    flush();
    route = next;
    mounted = !!route;
    began = visible && mounted ? now() : null;
    if (route) send('section_view', route.section);
  }
  // Hash updates alone are not views: a slow or failed mount may be superseded.
  win.addEventListener('portfolio:route-start', pause);
  win.addEventListener('portfolio:route-ready', enter);
  doc.addEventListener('visibilitychange', () => {
    visible = doc.visibilityState === 'visible';
    if (!visible) flush();
    else began = mounted && route ? now() : null;
  });
  win.addEventListener('pagehide', () => { visible = false; flush(); });
  win.addEventListener('pageshow', event => {
    if (event.persisted) { visible = doc.visibilityState === 'visible'; began = visible && mounted && route ? now() : null; }
  });
  win.setInterval(flush, 60000);
  win.addEventListener('portfolio:appearance', event => {
    if (!route || !mounted) return;
    const { source, changed } = event.detail ?? {};
    // A random roll and reset measure feature use, not a preference for a generated value.
    if (source === 'roll' || source === 'reset') { send('appearance_' + source, route.section); return; }
    if (!['selection', 'cycle'].includes(source)) return;
    for (const axis of axes) {
      const value = changed?.[axis];
      if (allowed[axis].has(value)) send('appearance_' + axis, route.section, value);
    }
  });
  // Listen after the carousel has canceled swipes and side-preview clicks.
  // The destination and any link text stay in the browser.
  doc.addEventListener('click', event => {
    if (!mounted || !route || event.defaultPrevented) return;
    if (route.section === 'projects') {
      const tile = event.target.closest?.('a.project-tile[data-project][href^="https://"]');
      if (tile && projects.has(tile.dataset.project)) send('project_open', 'projects', tile.dataset.project);
    } else if (['home', 'about'].includes(route.section) &&
        event.target.closest?.(':is(.outlets, .cvlinks) a[href^="/files/"][href$=".pdf" i]')) {
      send('cv_click', route.section);
    }
  });
  enter();
}
if (typeof window !== 'undefined') {
  const config = document.getElementById('portfolio-analytics');
  if (config) startAnalytics(window, document, JSON.parse(config.textContent));
}
