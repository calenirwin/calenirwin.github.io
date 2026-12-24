import { initAppearance, sceneryFor } from './looks.js';
// Start independent imports together. Only Story's explicit map control imports the atlas.
function loadPages(page, sub) {
  const feature = page === 'writing' ? import('./writing.js') :
    page === 'library' || (page === 'about' && sub === 'interests') ? import('./library.js') : null;
  return Promise.all([import('./pages.js'), feature]);
}
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const root = document.documentElement,
  skin = () => root.dataset.skin;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const quiet = () => motion.matches;
const house = $('#home'),
  nav = $$('.cast a'),
  stage = $('.stage'),
  modal = $('#looks'),
  pet = $('#pet');
// Real destinations remain usable without JavaScript or if the bundle fails.
const onHome = () => house && !house.hidden;
const normalClick = e => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
if (house) pet.disabled = false;
// Keep actual hrefs for crawlers, copy-link, new tabs and the static fallback.
// Only an ordinary click opts into the animated in-place experience.
document.addEventListener('click', e => {
  if (e.defaultPrevented || !normalClick(e)) return;
  const a = e.target.closest('a[data-route], a[data-project]');
  if (!a) return;
  const destination = a.dataset.route || (a.dataset.project ? 'projects/' + a.dataset.project : 'home');
  if (!house && (destination === 'home' || destination === 'writing')) return;
  e.preventDefault();
  if (house) location.hash = destination;
  else location.assign('/#' + destination);
});
root.classList.add('interactive');
// The track belongs to the document, including dynamic views and an expanded CV.
const mast = $('#mast');
const journey = mast.querySelector('.journey');
let framePending = false;
function measurePage() {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame(() => {
    framePending = false;
    const distance = root.scrollHeight - root.clientHeight;
    journey.hidden = distance < 2 || !!onHome();
    const travelled = journey.hidden ? 0 : Math.max(0, Math.min(1, scrollY / distance));
    mast.classList.toggle('compact', !journey.hidden && scrollY > 32);
    journey.style.setProperty('--progress', travelled);
    const percent = String(Math.round(100 * travelled));
    if (journey.getAttribute('aria-valuenow') !== percent) {
      journey.setAttribute('aria-valuenow', percent);
      journey.title = percent + '%';
    }
  });
}
const pageSize = new ResizeObserver(measurePage);
pageSize.observe($('#main'));
for (const name of ['scroll', 'resize', 'pageshow', 'portfolio:route-ready']) {
  window.addEventListener(name, measurePage, { passive: true });
}
measurePage();

const illustrated = () => root.dataset.art !== 'sculpt';
const pages = {
  home: '',
  about: 'About',
  projects: 'Projects',
  writing: 'Writing',
};
const { url: pic, first, arrival } = window.portfolioArt;
const cache = new Map();
function ready(key, priority = 'auto') {
  const url = pic(key);
  if (!cache.has(url)) {
    const image = new Image();
    image.fetchPriority = priority;
    image.src = url;
    cache.set(url, image.decode().catch(() => { cache.delete(url); }));
  }
  return cache.get(url);
}

// Warm a single destination on intent. Respect data saving and avoid heavy
// speculative downloads when a phone reports a constrained connection.
const limited = () => navigator.connection?.saveData || /2g|3g/.test(navigator.connection?.effectiveType);
function warm(a, committed = false) {
  if (!a || (limited() && !committed)) return;
  const [page, sub] = a.dataset.route?.split('/') || ['about', a.dataset.tab];
  if (!page || page === 'home') return;
  if (house || a.dataset.tab) loadPages(page, sub).catch(() => {});
  const key = first(page, sub);
  if (key) ready(key, committed ? 'high' : 'low');
}
for (const name of ['pointerover', 'focusin', 'pointerdown']) {
  document.addEventListener(name, event => {
    const a = event.target.closest('a[data-tab], a[data-route]');
    if (!a || (name === 'pointerover' && (event.pointerType !== 'mouse' || a.contains(event.relatedTarget)))) return;
    warm(a, name === 'pointerdown');
  }, { passive: true });
}

// Use the same files for first paint and for a new appearance. This also
// covers a fast portrait arriving before the background or navigation.
function lookArt(style, theme) {
  const original = style === 'sculpt';
  const base = 'styles/' + style + '/';
  const landscape = theme === 'dusk' ? (original ? 'dusk' : 'styles/' + sceneryFor(style) + '/land') : theme + 'land';
  const icons = original
    ? (theme === 'dusk' ? ['atlas', 'work', 'writing'] : [theme + '0', theme + '1']).map(k => 'nav/' + k)
    : [base + 'nav'];
  return { landscape, icons };
}
function waitForArt(page, sub) {
  const key = first(page, sub);
  const host = page === 'home' ? stage : page === 'projects' ? $('.front .bookart, .bigbook .bookart, .shelf-entry .bookart') :
    page === 'writing' ? $('.desk-art') : page === 'library' || sub === 'interests' ? $('.fireside') :
    $('#bio:not([hidden]) .profile-art, #story:not([hidden]) .story-chapter .rail');
  if (!key || !host) return arrival.finish();
  const end = arrival.start(host);
  const assets = [ready(key, 'high')];
  if (root.dataset.signing) {
    const { landscape, icons } = lookArt(root.dataset.art, skin());
    assets.push(...icons.map(file => ready(file)));
    if (page === 'home' || host.matches('.profile-art')) {
      assets.push(ready(landscape, 'high'));
      if (document.fonts) assets.push(document.fonts.load('1em CI' + root.dataset.type, 'Calen Irwin'));
    }
  }
  Promise.allSettled(assets).then(end);
}
const time = new Intl.DateTimeFormat('en-CA', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Toronto',
  hour12: true,
});
function tick() {
  $('#clock').textContent = time.format(new Date()).replace(/\./g, '').replace(/\s/g, ' ').toUpperCase();
}

if (house) {
  tick();
  setInterval(tick, 15000);
}
// Warm just the small contact sheets when there is intent to open the picker.
function preparePicker() {
  ready('styles/portraits');
  ready('styles/scenery');
  ready('styles/chibi');
  document.fonts?.load('1em Edition', 'Appearance').catch(() => {});
}
for (const event of ['pointerenter', 'pointerdown', 'focus']) {
  $('#wardrobe').addEventListener(event, preparePicker, { once: true });
}
const chibi = () => root.dataset.art.startsWith('chibi-');
const petSheet = () => chibi() ? 'styles/' + root.dataset.art + '/pet'
  : skin() === 'dusk' ? 'boop' : skin() + 'pet';
// Do not download the 454 KB pet sprite for visitors who never use it.
for (const event of ['pointerenter', 'focus']) pet?.addEventListener(event, () => {
  if (!quiet() && (!illustrated() || chibi())) ready(petSheet());
});
const xy = ['0 0', '100% 0', '0 100%', '100% 100%'];
const seqs = {
  atlas: [
    [0, 240],
    [1, 145],
    [2, 170],
    [3, 960],
    [2, 150],
    [1, 140],
    [0, 650],
  ],
  // A short glance at the metro, then back to the viewer.
  rail: [
    [0, 2350],
    [1, 210],
    [2, 1380],
    [1, 210],
    [3, 1150],
  ],
  writing: [
    [0, 270],
    [1, 250],
    [0, 220],
    [1, 210],
    [2, 220],
    [3, 1140],
    [2, 210],
    [0, 690],
  ],
  work: [
    [0, 300],
    [1, 220],
    [2, 430],
    [3, 1050],
    [2, 225],
    [1, 180],
    [0, 670],
  ],
  nook: [
    [0, 860],
    [1, 530],
    [2, 990],
    [3, 990],
    [2, 240],
    [0, 310],
  ],
  pet: [
    [0, 80],
    [1, 390],
    [2, 340],
    [3, 1200],
    [0, 190],
  ],
};
const clips = new WeakMap();
function freeze(el) {
  clearTimeout(clips.get(el));
  el.style.removeProperty('background-position');
}
export function animateFrame(el, key, loop = false, done = () => {}) {
  freeze(el);
  if (quiet() || (illustrated() && ['atlas', 'work', 'writing'].includes(key))) {
    done();
    return;
  }
  let i = 0;
  function step() {
    if (!el.isConnected || el.closest('[data-panel][hidden]')) return;
    if (quiet()) {
      freeze(el);
      done();
      return;
    }
    if (i === seqs[key].length) {
      if (!loop) {
        freeze(el);
        done();
        return;
      }
      i = 0;
    }
    const [frame, ms] = seqs[key][i++];
    // The other themes pair two scenes per sheet, one per row.
    let cell = frame;
    if (skin() !== 'dusk' && key !== 'pet' && key !== 'nook') {
      const rowStart = key === 'work' || key === 'rail' ? 2 : 0;
      const alternate = key === 'rail' ? frame === 2 : frame >= 2;
      cell = rowStart + Number(alternate);
    }
    el.style.backgroundPosition = xy[cell];
    clips.set(el, setTimeout(step, ms));
  }
  step();
}
let petTimer;
function stopPet() {
  clearTimeout(petTimer);
  if (!pet) return;
  freeze($('.boop'));
  const hugging = chibi() && !$('.boop').hidden;
  const previous = hugging && capture($('.boop'));
  $('.boop').hidden = true;
  $('.pair').hidden = false;
  if (hugging && !quiet() && onHome()) dissolve($('.pair'), previous, 190);
  $('#love').replaceChildren();
  pet.classList.remove('busy');
}
function hearts(target = $('#love')) {
  for (let i = 0; i < (quiet() ? 1 : 5); i++) {
    const s = document.createElement('span');
    s.innerHTML =
      '<svg class="heart" viewBox="0 0 32 30" fill="currentColor"><path d="M16 29C13 26 1 18 1 10 1 1 11-2 16 6 21-2 31 1 31 10 31 18 19 26 16 29Z"/></svg>';
    const h = s.firstChild;
    h.style.cssText =
      '--size:' +
      (4 + (i % 3)) +
      '%;--x:' +
      (quiet() ? 76 : 58 + i * 5) +
      '%;--y:' +
      (quiet() ? 8 : 24 - (i % 2) * 6) +
      '%;--dx:' +
      (i * 12 - 20) +
      'px;--dr:' +
      (i * 10 - 20) +
      'deg;animation-delay:' +
      i * 85 +
      'ms;';
    if (quiet()) h.style.animation = 'none';
    target.append(h);
    setTimeout(() => h.remove(), quiet() ? 900 : 2000);
  }
}
// About is also mounted from a template, so bind the portrait once.
$('#main').addEventListener('click', event => {
  const button = event.target.closest('.pet-jasper');
  if (button && !button.childElementCount) hearts(button);
});
if (pet)
  pet.onclick = async () => {
    const file = petSheet();
    if (pet.classList.contains('busy')) return;
    pet.classList.add('busy');
    const showHearts = () => {
      hearts();
      petTimer = setTimeout(stopPet, 1100);
    };
    if (quiet() || (illustrated() && !chibi())) return showHearts();
    await ready(file);
    if (file !== petSheet() || house.hidden || !pet.classList.contains('busy')) return;
    if (!cache.has(pic(file)) || quiet()) return showHearts();
    const previous = chibi() && capture($('.pair'));
    const b = $('.boop');
    b.style.backgroundImage = 'url(' + pic(file) + ')';
    b.hidden = false;
    $('.pair').hidden = true;
    if (chibi()) {
      dissolve(b, previous, 160);
      return showHearts();
    }
    animateFrame(b, 'pet', false, stopPet);
    petTimer = setTimeout(() => {
      if (pet.classList.contains('busy')) hearts();
    }, 700);
  };
const cast = $('.cast');
const projection = $('.projection');
let previewExit;
let hover, leaveTimer;

function releaseIcon() {
  if (!hover) return;
  freeze(hover.firstElementChild);
  hover.classList.remove('held');
  hover = null;
}
function endPreview(immediate = false) {
  clearTimeout(leaveTimer);
  releaseIcon();
  if (projection?.firstElementChild) {
    freeze(projection.firstElementChild);
    if (quiet() || immediate === true || !onHome()) {
      previewExit?.cancel();
      projection.replaceChildren();
    } else if (stage.classList.contains('preview')) {
      previewExit = projection.animate({ opacity: [1, 0], translate: ['0', '0 5px'] }, {
        duration: 170, easing: 'ease-out',
      });
      previewExit.onfinish = () => {
        if (!stage.classList.contains('preview')) projection.replaceChildren();
      };
    }
  }
  stage?.classList.remove('preview');
}
async function preview(a) {
  clearTimeout(leaveTimer);
  if (hover === a || modal.open) return;
  releaseIcon();
  hover = a;
  const key = a.dataset.scene;
  a.classList.add('held');
  animateFrame(a.firstElementChild, key, true);
  if (onHome()) {
    if (limited()) return;
    // Keep the last pose on screen until its replacement has decoded.
    const file = illustrated() ? 'styles/' + root.dataset.art + '/' + key
      : skin() === 'dusk' ? key : skin() + (key === 'writing' ? '1' : '0');
    if (!quiet()) await ready(file, 'low');
    if (a !== hover || !onHome() || modal.open) return;
    previewExit?.cancel();
    // The same sprite stays mounted for the entire visit to the navigation.
    // Swapping its sheet preserves the entrance animation and keeps the portrait hidden.
    const large = projection.firstElementChild || document.createElement('span');
    const change = large.parentNode && large.className !== 'still ' + key;
    const previous = change && !quiet() && capture(large);
    large.className = 'still ' + key;
    if (!large.parentNode) projection.append(large);
    stage.classList.add('preview');
    animateFrame(large, key, true);
    if (previous) dissolve(large, previous, 160);
  }
}

// Treat the gutters as part of the nav. Allow a small detour outside its bounds.
cast.onpointerenter = () => clearTimeout(leaveTimer);
cast.onpointerleave = (e) => {
  if (e.pointerType !== 'mouse') return;
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(endPreview, 115);
};
cast.onfocusout = (e) => {
  if (!cast.contains(e.relatedTarget) && !cast.matches(':hover')) endPreview();
};
window.addEventListener('blur', endPreview);
nav.forEach((a) => {
  a.onpointerenter = (e) => {
    if (e.pointerType === 'mouse') preview(a);
  };
  a.onfocus = () => {
    if (a.matches(':focus-visible')) preview(a);
  };
});
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.cast')) endPreview();
});
motion.addEventListener('change', () => {
  endPreview();
  stopPet();
  const rail = $('#story:not([hidden]) .rail:not([data-later])');
  if (rail && !quiet()) animateFrame(rail, 'rail', true);
});
$('.skip-link').onclick = (e) => {
  e.preventDefault();
  $('#main').focus();
};
function cue() {
  if (onHome() && !quiet() && !root.dataset.signing && !document.hidden && !hover && !modal.open) {
    const a = nav[cue.n++ % nav.length];
    animateFrame(a.firstElementChild, a.dataset.scene);
  }
}
cue.n = 0;
if (house) {
  setTimeout(cue, 1200);
  setInterval(cue, 4900);
}

// Hold the outgoing image while the new one comes in. Capture the exact
// sprite frame, including its crop, rather than reloading a whole scene.
function capture(el) {
  const { backgroundImage, backgroundPosition, backgroundSize, opacity } = getComputedStyle(el);
  const frame = { backgroundImage, backgroundPosition, backgroundSize, opacity };
  if (el.parentElement === projection || el.matches('.profile-art .atlas')) {
    Object.assign(frame, {
      left: el.offsetLeft + 'px', top: el.offsetTop + 'px',
      width: el.offsetWidth + 'px', height: el.offsetHeight + 'px',
    });
  }
  return frame;
}
function dissolve(el, previous, duration = 280) {
  if (previous.backgroundImage === 'none') return;
  const backdrop = el.matches('.scenery, .look-land');
  const old = document.createElement('span');
  old.className = 'outgoing-art';
  old.setAttribute('aria-hidden', 'true');
  Object.assign(old.style, previous);
  if (backdrop) {
    // The landscape is opaque. Revealing it underneath keeps the sky lit.
    el.prepend(old);
  } else {
    el.after(old);
    el.animate({ opacity: [0, 1] }, { duration, easing: 'ease-out' });
  }
  const fade = old.animate({ opacity: [previous.opacity, 0] }, { duration, easing: 'ease-in-out' });
  fade.onfinish = fade.oncancel = () => old.remove();
}

// Decode the requested artwork before swapping the stage. Older loads cannot
// override a later selection, roll or reset.
let requested = '';
async function applyLook({ style, theme }) {
  const key = style + ':' + theme;
  if (requested === key) return;
  requested = key;
  if (root.dataset.art === style && skin() === theme) return;

  const original = style === 'sculpt';
  const { landscape, icons } = lookArt(style, theme);
  if (onHome() || modal.open) icons.push(first('home', '', { art: style, skin: theme }), landscape);
  const profileArt = $('#bio:not([hidden]) .profile-art .atlas');
  const desk = $('.desk-art .writing');
  if (desk || profileArt) icons.push(first(desk ? 'writing' : 'about', '', { art: style, skin: theme }));
  await Promise.all(icons.map(key => ready(key)));
  if (requested !== key) return;

  arrival.cancel();
  stopPet();
  endPreview(true);
  const sceneChanged = skin() !== theme;
  const changing = [];
  if (!quiet()) {
    if (sceneChanged || theme === 'dusk') {
      if (onHome()) changing.push($('.scenery'));
      if (modal.open) changing.push($('.look-land'));
    }
    if (root.dataset.art !== style || original) {
      if (onHome()) changing.push($('.pair'));
      if (profileArt) changing.push(profileArt);
      if (modal.open) changing.push($('.look-pair'));
      changing.push(...nav.map(a => a.firstElementChild));
    }
  }
  const before = changing.map(capture);
  for (const a of nav) freeze(a.firstElementChild);
  root.dataset.art = style;
  root.dataset.skin = theme;
  if (!sceneChanged && desk?.isConnected) animateFrame(desk, 'writing', true);
  changing.forEach((el, i) => dissolve(el, before[i]));
  if (sceneChanged) {
    $('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--paper').trim();
    const rail = $('#story:not([hidden]) .rail:not([data-later])');
    if (rail) animateFrame(rail, 'rail', true);
    window.dispatchEvent(new Event('skin'));
  }
}
const { cycle, closeAppearance } = initAppearance(applyLook, () => {
  endPreview(true);
  stopPet();
});

let start;
pet?.addEventListener(
  'touchstart',
  (e) => {
    start = e.touches[0].clientX;
  },
  { passive: true },
);
pet?.addEventListener(
  'touchend',
  (e) => {
    let d = e.changedTouches[0].clientX - start;
    if (Math.abs(d) > 55) cycle(d < 0 ? 1 : -1);
  },
  { passive: true },
);
document.addEventListener('keydown', (e) => {
  if (modal.open) return;
  if (e.key === 'Escape') {
    if (!house) location.assign($('.back')?.href || '/');
    else if (onHome()) endPreview();
    else if (location.hash.startsWith('#writing/')) location.hash = 'writing';
    else location.hash = location.hash.startsWith('#library/') ? 'about/interests' : 'home';
  }
  if (onHome() && !e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey &&
      !e.target.closest('input, textarea, select, [contenteditable], a, button') &&
      ['ArrowLeft', 'ArrowRight'].includes(e.key))
    cycle(e.key === 'ArrowRight' ? 1 : -1);
});
document.addEventListener('pointermove', (e) => {
  if (!onHome() || quiet() || modal.open || e.pointerType !== 'mouse') return;
  house.style.setProperty('--shift', (e.clientX / innerWidth - 0.5) * -1.15 + '%');
});
function sky() {
  const canvas = $('#air'),
    ctx = canvas.getContext('2d');
  let w,
    h,
    stars,
    raf,
    last = 0;
  function size() {
    if (house.hidden) return;
    const d = Math.min(devicePixelRatio, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * d;
    canvas.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    // Store normalized positions once. Resizing the scene must not re-roll the sky.
    stars ??= Array.from({ length: Math.min(210, 100 + w / 18) }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      p: Math.random() * 6.28,
      r: Math.random() * 1.15 + 0.22,
      s: 0.35 + Math.random() * 0.7,
      i,
    }));
    draw(performance.now(), true);
  }
  function draw(t, resized = false) {
    cancelAnimationFrame(raf);
    if (house.hidden || document.hidden || !w) return;
    if (!quiet()) raf = requestAnimationFrame(draw);
    if (!resized && t - last < 33) return;
    last = t;
    ctx.clearRect(0, 0, w, h);
    const theme = skin(),
      snow = theme === 'north',
      glitter = theme === 'quest';
    for (const a of stars) {
      let x = w * a.x,
        y = h * a.y * 0.57,
        r = a.r,
        g = 0.32 + 0.28 * Math.sin(a.p + t * 0.0016 * a.s);
      if (snow && a.i % 2 === 0) {
        y = (t * 0.035 * a.s + a.y * h) % h;
        x += 19 * Math.sin(a.p + y / 65);
        r *= 1.65;
        g = 0.51;
      } else if (a.i % 6 === 0) {
        x += 15 * Math.sin(a.p + t * 0.0005);
        y = h * (0.75 + a.y * 0.23) + 12 * Math.cos(a.p + t * a.s * 0.001);
        r *= 1.4;
        g *= 1.35;
      }
      ctx.fillStyle = a.i % 6 ? '#dee8ff' : '#ffe6a1';
      ctx.globalAlpha = g;
      if (a.i % 11 === 0 || (glitter && a.i % 3 === 0)) {
        r *= 2.65;
        ctx.fillRect(x - 0.65, y - r, 1.3, 2 * r);
        ctx.fillRect(x - r, y - 0.65, 2 * r, 1.3);
      } else {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  new ResizeObserver(size).observe(canvas);
  document.addEventListener('visibilitychange', size);
  motion.addEventListener('change', size);
  window.addEventListener('skin', size);
  size();
}
let dispose, routeVersion = 0;
async function route() {
  const version = ++routeVersion;
  if (version > 1) arrival.cancel();
  delete root.dataset.analyticsRoute;
  delete root.dataset.analyticsProject;
  window.dispatchEvent(new Event('portfolio:route-start'));
  let [p, sub] = location.hash.slice(1).split('/');
  // CV and Library are now chapters of About. Keep their old links working.
  if (p === 'cv' || (p === 'library' && sub !== 'listen')) {
    sub = p === 'cv' ? 'resume' : 'interests';
    p = 'about';
    history.replaceState(null, '', '#about/' + sub);
  }
  const listening = p === 'library';
  if (!Object.hasOwn(pages, p) && !listening) p = 'home';
  if (p === 'projects' && sub === 'consulting') {
    sub = 'pellinore';
    history.replaceState(null, '', '#projects/pellinore');
  }
  dispose?.();
  dispose = null;
  endPreview();
  stopPet();
  if (modal.open) closeAppearance();
  root.dataset.page = p;
  house.hidden = p !== 'home';
  delete root.dataset.opening;
  const inside = $('#inside');
  inside.hidden = p === 'home';
  inside.replaceChildren();
  const label = listening ? 'About' : pages[p];
  document.title = p === 'about' && sub === 'resume' ? 'Calen Irwin · Résumé' : (label ? label + ' · ' : '') + 'Calen Irwin';
  for (const a of nav) {
    if (a.dataset.route === (listening ? 'about' : p)) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  if (p !== 'home') {
    inside.setAttribute('aria-busy', 'true');
    arrival.start();
    const image = first(p, sub);
    if (image) ready(image, 'high');
    try {
      const [{ mountPage }, feature] = await loadPages(p, sub);
      if (version !== routeVersion) return;
      dispose = mountPage(p, sub, inside, animateFrame, feature);
    } catch (error) {
      if (version !== routeVersion) return;
      arrival.cancel();
      const anchor = sub === 'interests' ? '#interests' : sub === 'cv' || sub === 'resume' ? '#cv' : sub ? '#story' : '';
      const fallback = p === 'projects' ? '/projects/' : p === 'writing' ? '/blog/' : '/about/' + anchor;
      location.replace(fallback);
      return;
    } finally {
      if (version === routeVersion) inside.removeAttribute('aria-busy');
    }
  } else inside.removeAttribute('aria-busy');
  waitForArt(p, sub);
  const article = inside.querySelector('[data-experiment] h1');
  if (article) document.title = article.textContent + ' · Calen Irwin';
  if (location.hash) $('#main').focus({ preventScroll: true });
  // Only committed mounts count, never the click, a pending hash or a stale load.
  root.dataset.analyticsRoute = listening ? 'about' : p;
  if (p === 'projects' && inside.querySelector('.project-open')) root.dataset.analyticsProject = sub;
  window.dispatchEvent(new Event('portfolio:route-ready'));
}
if (house) {
  window.addEventListener('hashchange', route);
  route();
  sky();
} else if ($('.about-flow')) {
  // Enhance the permanent /about/ URL in place. The same anchors work without JS.
  async function standalone() {
    const version = ++routeVersion;
    const sub = location.hash.slice(1);
    if (version > 1) arrival.cancel();
    if (sub === 'main') return arrival.cancel();
    try {
      const [{ mountPage }, feature] = await loadPages('about', sub);
      if (version !== routeVersion) return;
      dispose?.();
      window.scrollTo(0, 0);
      dispose = mountPage('about', sub, $('#inside'), animateFrame, feature);
      waitForArt('about', sub);
      if (version > 1) $('#main').focus({ preventScroll: true });
    } catch {
      if (version !== routeVersion) return;
      arrival.cancel();
      delete root.dataset.chapter;
      $$('.about-flow [data-panel]').forEach(el => { el.hidden = false; });
      $('.credentials').open = true;
    }
  }
  window.addEventListener('hashchange', standalone);
  standalone();
} else if (root.dataset.page === 'writing') {
  waitForArt('writing');
  import('./writing.js').then(({ enhanceWriting }) => enhanceWriting($('#inside'), animateFrame)).catch(() => {});
} else if (root.dataset.page === 'projects') {
  waitForArt('projects', location.pathname.split('/')[2]);
}
