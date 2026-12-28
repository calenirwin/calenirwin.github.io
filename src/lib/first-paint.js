// Apply only known choices, before the first paint. Keep the original keys and ?type= links.
window.portfolioArt = (() => {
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

  // Use the same keys for the preload, picker changes, the desk and hover previews.
  const phone = matchMedia('(max-width: 760px)');
  const small = /^(sculpt|christmas|dusk|atlas|work|writing|nav\/\w+|\w+(?:land|0|1))$/;
  function url(key) {
    if (key === 'headshot') return root.dataset.headshot;
    if (key === 'styles/scenery') return '/portfolio/art/' + key + '.webp?v=4x4';
    if (key === 'christmasland' && matchMedia('(max-aspect-ratio: 4/5)').matches)
      return '/portfolio/art/christmas-portrait.webp';
    const light = phone.matches && small.test(key);
    return '/portfolio/art/' + (light ? 'light/' : '') + key + '.webp';
  }
  function assets(style = root.dataset.art, theme = root.dataset.skin) {
    const dusk = theme === 'dusk';
    const land = dusk ? 'dusk' : theme + 'land';
    if (style === 'sculpt') {
      const [atlas, work, writing] = dusk
        ? ['atlas', 'work', 'writing'] : [theme + '0', theme + '0', theme + '1'];
      return {
        home: dusk ? 'sculpt' : theme, land, atlas, work, writing,
        icons: [...new Set([atlas, work, writing])].map(k => 'nav/' + k),
        pet: dusk ? 'boop' : theme + 'pet',
      };
    }
    const base = 'styles/' + style + '/';
    const landscape = art.find(a => a.id === style).scenery || style;
    const scenes = base + theme + '-scenes';
    const nav = dusk ? base + 'nav' : 'light/' + scenes;
    return {
      home: base + (dusk ? 'home' : theme),
      land: dusk ? 'styles/' + landscape + '/land' : land,
      atlas: dusk ? base + 'atlas' : scenes,
      work: dusk ? base + 'work' : scenes,
      writing: dusk ? base + 'writing' : scenes,
      icons: [nav], nav, pet: base + (dusk ? 'pet' : theme + '-pet'),
    };
  }
  function setArt() {
    const custom = root.dataset.art !== 'sculpt';
    const files = assets();
    for (const key of ['home', 'atlas', 'work', 'writing', 'nav', 'land']) {
      const prop = '--art-' + key;
      if (custom) root.style.setProperty(prop, 'url(' + url(files[key]) + ')');
      else root.style.removeProperty(prop);
    }
  }
  setArt();
  function first(section, sub) {
    if (section === 'home') return assets().home;
    if (section === 'writing') return sub ? null : assets().writing;
    if (section === 'projects') {
      return 'projects/' + (['dumb-gull', 'composable-engineering'].includes(sub) ? sub : 'glatisant');
    }
    if (section === 'about' && !['cv', 'resume'].includes(sub)) return root.dataset.headshot ? 'headshot' : null;
    return null;
  }
  const home = root.dataset.page === 'home';
  const [hash, part] = location.hash.slice(1).split('/');
  const direct = home && ['about', 'cv', 'writing', 'projects'].includes(hash);
  const section = direct ? hash : root.dataset.page;
  const sub = direct ? part : home ? '' : location.pathname.split('/')[2] || hash;
  if (direct) {
    root.dataset.opening = section;
    // Restore the standalone homepage even if the router fails to load.
    setTimeout(() => { delete root.dataset.opening; }, 7500);
  }
  // Only a known interior destination pays for the additional modules.
  // Use the versioned map so each parallel request is reused by import().
  if (direct || section === 'about') {
    const { imports } = JSON.parse(document.querySelector('script[type="importmap"]').textContent);
    const dependencies = direct ? ['pages'] : [];
    if (section === 'about') dependencies.push('jasper', 'age');
    if (section === 'writing') dependencies.push('writing');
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
  return { first, url, assets, setArt, opening: direct || !!image };
})();
