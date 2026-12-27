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
  const small = /^(sculpt|christmas|dusk|atlas|work|writing|jasper-poses|nook-\w+|nav\/\w+|\w+(?:land|0|1))$/;
  function url(key) {
    if (key === 'styles/scenery' || key === 'styles/portraits') return '/portfolio/art/' + key + '.webp?v=4x4';
    if (key === 'christmasland' && matchMedia('(max-aspect-ratio: 4/5)').matches)
      return '/portfolio/art/christmas-portrait.webp';
    const light = phone.matches && small.test(key);
    return '/portfolio/art/' + (light ? 'light/' : '') + key + '.webp';
  }
  function first(section, sub, { skin, art } = root.dataset) {
    const custom = art !== 'sculpt', dusk = skin === 'dusk';
    if (section === 'home') return custom ? 'styles/' + art + '/home' : dusk ? 'sculpt' : skin;
    if (section === 'writing') {
      if (sub) return null;
      return art.startsWith('chibi-') ? 'styles/' + art + '/writing' : dusk ? 'writing' : skin + '1';
    }
    if (section === 'projects') {
      if (sub === 'hnef' || sub === 'hnefatafl') return 'light/token';
      return !sub || sub === 'dumb-gull' ? 'light/gull' : null;
    }
    if (section === 'library') return 'nook-' + skin;
    if (section === 'about' && !['cv', 'resume'].includes(sub)) {
      return 'jasper-poses';
    }
    return null;
  }
  const home = root.dataset.page === 'home';
  const [hash, part] = location.hash.slice(1).split('/');
  const direct = home && ['about', 'cv', 'library', 'writing', 'projects'].includes(hash);
  let section = direct ? hash : root.dataset.page;
  const sub = direct ? part : home ? '' : location.pathname.split('/')[2] || hash;
  if (section === 'about' && sub === 'interests') section = 'library';
  if (direct) {
    root.dataset.opening = section;
    // Restore the standalone homepage even if the router fails to load.
    setTimeout(() => { delete root.dataset.opening; }, 7500);
  }
  // Only a known interior destination pays for the additional modules.
  // Use the versioned map so each parallel request is reused by import().
  if (direct || section === 'about' || section === 'library') {
    const { imports } = JSON.parse(document.querySelector('script[type="importmap"]').textContent);
    const dependencies = direct ? ['pages', 'content'] : section === 'library' ? ['content'] : [];
    if (section === 'about') dependencies.push('jasper', 'age');
    if (section === 'writing') dependencies.push('writing');
    if (section === 'library') dependencies.push('library');
    for (const file of dependencies) {
      const link = document.createElement('link');
      link.rel = 'modulepreload';
      link.href = imports['/portfolio/' + file + '.js'];
      document.head.append(link);
    }
  }
  const image = first(section, sub);
  if (image) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.fetchPriority = 'high';
    link.href = url(image);
    document.head.append(link);
  }
  return { first, url, opening: direct || !!image };
})();
