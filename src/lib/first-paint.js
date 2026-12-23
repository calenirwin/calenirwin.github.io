// Apply only known choices, before the first paint. Keep the original keys and ?type= links.
(() => {
  const root = document.documentElement;
  const { art, themes, fonts } = JSON.parse(document.getElementById('appearance-options').textContent);
  const select = (items, value) => items.find((item) => item.id === value)?.id;
  const read = (key) => {
    try {
      return localStorage.getItem('ci:' + key);
    } catch {
      return null;
    }
  };
  const query = new URL(location.href).searchParams;
  root.dataset.skin = select(themes, read('skin')) || root.dataset.skin;
  root.dataset.art = select(art, read('art')) || root.dataset.art;
  root.dataset.type =
    select(fonts, query.get('type')) || select(fonts, read('type')) || root.dataset.type;
})();

// Run before the stylesheets discover CSS backgrounds. Both preloads and
// hover/touch warming use the visitor's selected outfit and the same size.
window.portfolioArt = (() => {
  const root = document.documentElement;
  const phone = matchMedia('(max-width: 760px)');
  const small = /^(sculpt|dusk|atlas|work|writing|rail|nook-\w+|nav\/\w+|\w+(?:land|0|1))$/;
  function url(key) {
    const light = phone.matches && small.test(key);
    return '/portfolio/art/' + (light ? 'light/' : '') + key + '.webp';
  }
  function first(section, sub) {
    const { skin, art } = root.dataset;
    const custom = art !== 'sculpt', dusk = skin === 'dusk';
    if (section === 'home') return custom ? 'styles/' + art + '/home' : dusk ? 'sculpt' : skin;
    if (section === 'writing') return sub ? null : dusk ? 'writing' : skin + '1';
    if (section === 'projects') {
      if (sub === 'hnef' || sub === 'hnefatafl') return 'light/token';
      return !sub || sub === 'dumb-gull' ? 'light/gull' : null;
    }
    if (section === 'library' || (section === 'about' && sub === 'interests')) return 'nook-' + skin;
    if (section === 'about') {
      if (sub === 'cv' || sub === 'resume') return null;
      if (sub && sub !== 'bio') return dusk ? 'rail' : skin + '1';
      return custom ? 'styles/' + art + '/work' : dusk ? 'work' : skin + '0';
    }
    return null;
  }
  function scene(section, sub) {
    if (section === 'projects') return 'work';
    if (section === 'writing') return 'writing';
    if (section === 'library' || sub === 'interests') return 'reading';
    if (section === 'about' && sub && sub !== 'bio') return 'story';
    return 'fetch';
  }
  const home = root.dataset.page === 'home';
  const [hash, part] = location.hash.slice(1).split('/');
  const direct = home && ['about', 'cv', 'library', 'writing', 'projects'].includes(hash);
  const section = direct ? hash : root.dataset.page;
  const sub = direct ? part : home ? '' : location.pathname.split('/')[2] || hash;
  if (direct) {
    root.dataset.opening = scene(section, sub);
    // Restore the static links if the navigation module never arrives.
    setTimeout(() => { delete root.dataset.opening; }, 8000);
  }
  if (root.dataset.page === 'about') {
    root.dataset.chapter = hash === 'interests' ? hash :
      ['story', 'map'].includes(hash) || hash.startsWith('story-') ? 'story' : 'bio';
  }
  // Only a known interior destination pays for the additional modules.
  // Use the versioned map so each parallel request is reused by import().
  if (direct || section === 'about') {
    const { imports } = JSON.parse(document.querySelector('script[type="importmap"]').textContent);
    const dependencies = ['pages', 'content'];
    if (section === 'writing') dependencies.push('writing');
    if (section === 'library' || sub === 'interests') dependencies.push('library');
    for (const file of dependencies) {
      const link = document.createElement('link');
      link.rel = 'modulepreload';
      link.href = imports['/portfolio/' + file + '.js'];
      document.head.append(link);
    }
  }
  function preload(href) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.fetchPriority = 'high';
    link.href = href;
    document.head.append(link);
  }
  const once = 'ci:meadow';
  const constrained = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType);
  let intro = false;
  try {
    intro = section === 'home' && !constrained && !matchMedia('(prefers-reduced-motion: reduce)').matches
      && !sessionStorage.getItem(once);
  } catch { /* Storage is optional. */ }
  const size = () => phone.matches ? '-small' : '';
  if (intro) {
    // Start in the head. Waiting for the whole site stylesheet starves
    // the opening on slower connections.
    preload('/portfolio/films/fetch' + size() + '.avif');
    preload('/portfolio/films/jasper' + size() + '.avif');
  }
  const image = first(section, sub);
  if (image) preload(url(image));
  return { first, url, scene, initial: [section, sub], intro, constrained, once, size };
})();
