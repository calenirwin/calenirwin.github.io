import { initAppearance, lookTiming } from './looks.js';
// Start independent imports together.
function loadPages(page) {
  const feature = page === 'about' ? import('./jasper.js') :
    page === 'writing' ? import('./writing.js') : null;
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
  const a = e.target.closest('a[data-route]');
  if (!a) return;
  const destination = a.dataset.route;
  if (!house && (destination === 'home' || destination === 'writing')) return;
  e.preventDefault();
  if (house) location.hash = destination;
  else location.assign('/#' + destination);
});
root.classList.add('interactive');

// About is mounted from a template on each visit. Share one Toronto clock
// across the permanent page and every in-place copy of the contact links.
if ($('.calendar-sheet')) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', day: 'numeric' });
  const hour = 3_600_000;
  let timer;
  function refreshCalendar() {
    window.clearTimeout(timer);
    if (document.hidden) return;
    const now = Date.now();
    const date = day.format(now);
    for (const sheet of document.querySelectorAll('.calendar-sheet')) {
      if (sheet.dataset.day !== date) sheet.dataset.day = date;
    }
    // Toronto midnight always lands on the hour, even across daylight saving changes.
    timer = window.setTimeout(refreshCalendar, hour - now % hour);
  }
  refreshCalendar();
  window.addEventListener('portfolio:route-ready', refreshCalendar);
  window.addEventListener('pageshow', refreshCalendar);
  document.addEventListener('visibilitychange', refreshCalendar);
}

// Keep the fixed header legible when copy scrolls underneath it.
const mast = $('#mast');
function shadeHeader() {
  mast.style.setProperty('--wash', onHome() ? 0 : Math.min(1, Math.max(0, scrollY / 72)));
}
for (const name of ['scroll', 'pageshow', 'portfolio:route-ready']) {
  window.addEventListener(name, shadeHeader, { passive: true });
}
shadeHeader();

const illustrated = () => root.dataset.art !== 'sculpt';
const pages = Object.fromEntries(nav.map(link => [link.dataset.route, link.dataset.title]));
pages.home = document.title;
const { url: pic, first, assets: artwork, setArt, arrival } = window.portfolioArt;
function matchBrowserColour() {
  $('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--paper').trim();
}
matchBrowserColour();
const cache = new Map();
const sheets = new Map();
function ready(key, priority = 'auto') {
  const url = pic(key);
  if (!cache.has(url)) {
    const image = new Image();
    image.fetchPriority = priority;
    image.src = url;
    const entry = { image };
    entry.promise = image.decode().then(() => {
      if (['styles/wardrobe', 'styles/scenery'].includes(key)) sheets.set(key, image);
      entry.image = null;
    }).catch(() => { cache.delete(url); });
    cache.set(url, entry);
  }
  const entry = cache.get(url);
  if (priority === 'high' && entry.image && !entry.image.complete) entry.image.fetchPriority = 'high';
  return entry.promise;
}

// Warm a single destination on intent. Respect data saving and avoid heavy
// speculative downloads when a phone reports a constrained connection.
const limited = () => navigator.connection?.saveData || /2g|3g/.test(navigator.connection?.effectiveType);
function warm(a, committed = false) {
  if (!a || (limited() && !committed)) return;
  const [page, sub] = a.dataset.route.split('/');
  if (!page || page === 'home') return;
  if (house) loadPages(page).catch(() => {});
  const key = first(page, sub);
  if (key) ready(key, committed ? 'high' : 'low');
}
for (const name of ['pointerover', 'focusin', 'pointerdown']) {
  document.addEventListener(name, event => {
    const a = event.target.closest('a[data-route]');
    if (!a || (name === 'pointerover' && (event.pointerType !== 'mouse' || a.contains(event.relatedTarget)))) return;
    warm(a, name === 'pointerdown');
  }, { passive: true });
}

function waitForArt(page, sub) {
  const key = first(page, sub);
  const host = page === 'home' ? stage : page === 'projects' ? $('.front .project-preview, .project-preview') :
    page === 'writing' ? $('.desk-art') : $('.bio-portrait');
  if (!key || !host) return arrival.finish();
  const end = arrival.start(host);
  const assets = [ready(key, 'high')];
  if (root.dataset.signing) {
    const { land: landscape, icons } = artwork();
    assets.push(...icons.map(file => ready(file)));
    if (page === 'home') {
      assets.push(ready(landscape, 'high'));
      if (document.fonts) assets.push(document.fonts.load('1em CI' + root.dataset.type, 'Calen Irwin'));
    }
  }
  Promise.allSettled(assets).then(end);
}

// The picker and homepage use different crops of the Christmas scene.
const christmasPreview = () => matchMedia('(max-width: 900px) and (orientation: portrait), (max-height: 560px)').matches
  ? 'light/christmasland' : 'christmas-portrait';
function preparePicker() {
  if (skin() === 'christmas') ready(christmasPreview());
  ready('styles/wardrobe');
  ready('styles/scenery');
}
for (const event of ['pointerenter', 'pointerdown', 'focus']) {
  $('#wardrobe').addEventListener(event, preparePicker, { once: true });
}
const chibi = () => root.dataset.art.startsWith('chibi-');
const petSheet = () => artwork().pet;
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
    if (!el.isConnected) return;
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
    if (skin() !== 'dusk' && key !== 'pet') {
      const rowStart = key === 'work' ? 2 : 0;
      cell = rowStart + Number(frame >= 2);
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
    const file = artwork()[key];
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
  const style = getComputedStyle(el, el.id === 'inside' ? '::before' : null);
  const { backgroundImage, backgroundPosition, backgroundSize } = style;
  const frame = { backgroundImage, backgroundPosition, backgroundSize };
  // The winter panorama fills a tall phone. Keep its old bounds and fade
  // mask independent of the next landscape, including on reading pages.
  if (el.matches('.scenery, #inside')) {
    const { top, left, width, height, maskImage, maskComposite, transform, zIndex } = style;
    Object.assign(frame, { top, left, width, height, maskImage, maskComposite, transform, zIndex });
  }
  if (el.parentElement === projection || el.matches('.desk-art .writing')) {
    Object.assign(frame, {
      left: el.offsetLeft + 'px', top: el.offsetTop + 'px',
      width: el.offsetWidth + 'px', height: el.offsetHeight + 'px',
    });
  }
  return frame;
}
// Retarget a quick second selection from the visible blend. Keep at most
// two outgoing frames per layer, even when an arrow key is held down.
const transitions = new WeakMap();
function dissolve(el, previous, duration) {
  const pending = transitions.get(el);
  const skip = !previous || previous.backgroundImage === 'none' || quiet();
  const layers = [];
  const progress = pending?.enter?.effect.getComputedTiming().progress ?? 1;
  pending?.enter?.cancel();
  for (const layer of pending?.layers || []) {
    const { node, exit } = layer;
    const opacity = layer.opacity * (1 - (exit.effect.getComputedTiming().progress ?? 1));
    exit.oncancel = null;
    exit.cancel();
    if (!skip && !duration && opacity > .01) layers.push({ node, opacity });
    else node.remove();
  }
  transitions.delete(el);
  if (skip) {
    if (previous instanceof Element) previous.remove();
    return;
  }
  const backdrop = el.matches('.look-land, .palette');
  const old = previous instanceof Element ? previous : document.createElement('span');
  if (old !== previous) Object.assign(old.style, previous);
  old.className = 'outgoing-art';
  old.setAttribute('aria-hidden', 'true');
  if (backdrop) el.insertBefore(old, el.querySelector('.outgoing-art'));
  else if (el.id === 'inside') el.append(old);
  else el.after(old);
  const timing = duration ? { duration, easing: 'cubic-bezier(.22,.68,.24,1)' } : lookTiming;
  const enter = backdrop ? null : el.animate({ opacity: [0, 1] }, {
    ...timing, fill: 'backwards', pseudoElement: el.id === 'inside' ? '::before' : null,
  });
  layers.push({ node: old, opacity: progress });
  layers.sort((a, b) => b.opacity - a.opacity);
  if (layers.length > 2) {
    layers.pop().node.remove();
    if (!backdrop) {
      const total = layers[0].opacity + layers[1].opacity;
      for (const layer of layers) layer.opacity /= total;
    }
  }
  transitions.set(el, { enter, layers });
  for (const layer of layers) {
    const { node, opacity } = layer;
    node.style.opacity = opacity;
    const exit = layer.exit = node.animate({ opacity: [opacity, 0] }, { ...timing, fill: 'both' });
    exit.onfinish = exit.oncancel = () => {
      node.remove();
      if (transitions.get(el)?.layers === layers) transitions.delete(el);
    };
  }
}

// The same small sheets that paint the buttons provide an immediate first
// frame. Extract one cell at its native size, never a full-screen bitmap.
function proof(tile) {
  const sheet = sheets.get(tile.sheet);
  const w = sheet.naturalWidth / tile.columns;
  const h = sheet.naturalHeight / tile.rows;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.className = 'look-proof';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.getContext('2d').drawImage(sheet, tile.index % tile.columns * w,
    Math.floor(tile.index / tile.columns) * h, w, h, 0, 0, w, h);
  return canvas;
}

function lookFiles({ style, theme }) {
  const { land: landscape, icons, home: portrait, writing } = artwork(style, theme);
  const files = [portrait, landscape, ...icons];
  if (modal.open && theme === 'christmas') files.push(christmasPreview());
  const desk = $('.desk-art .writing');
  if (desk) files.push(writing);
  return { portrait, landscape, files, desk };
}

function warmLook(choice) {
  if (limited() || !modal.open) return;
  for (const file of lookFiles(choice).files) ready(file, 'low');
}

// Show a matching preview next frame, unless the full artwork is already
// ready. A change of selection invalidates both paths, even for A → B → A.
async function showFirstFrame(targets, current, decoded) {
  const pending = targets.filter(([el, file, before]) => {
    // Only the full landscape has the correct crop for the page behind the picker.
    if (el.matches('.scenery')) return false;
    const frame = el.querySelector('.look-proof');
    return file !== (frame?.dataset.file || before);
  });
  if (!pending.length) return;
  const needs = new Set(pending.map(([, , , tile]) => tile.sheet));
  let complete = false;
  decoded.then(() => { complete = true; });
  await Promise.all([...needs].map(sheet => ready(sheet, 'high')));
  if (complete || current !== revision) return;
  await new Promise(requestAnimationFrame);
  if (complete || current !== revision) return;
  const frames = pending.filter(([, , , tile]) => sheets.has(tile.sheet))
    .map(([el, file, , tile]) => {
      const canvas = proof(tile);
      canvas.dataset.file = file;
      return { el, canvas, previous: el.querySelector('.look-proof') || capture(el) };
    });
  for (const { el, canvas, previous } of frames) {
    el.querySelector('.look-detail')?.remove();
    el.style.backgroundImage = 'none';
    el.append(canvas);
    dissolve(el, previous);
  }
}

let requested = '';
let revision = 0;
async function applyLook({ style, theme }, tiles) {
  const key = style + ':' + theme;
  if (requested === key) return;
  requested = key;
  const current = ++revision;
  const same = root.dataset.art === style && skin() === theme;
  const { portrait, landscape, files, desk } = lookFiles({ style, theme });
  const prior = { style: root.dataset.art, theme: skin() };
  const previousLand = artwork().land;
  const previousPair = first('home');
  const targets = [
    [$('.look-pair'), portrait, previousPair, tiles.portrait],
    [$('.look-land'), landscape, previousLand, tiles.landscape],
  ];
  if (onHome() || house?.querySelector('.look-proof')) targets.push(
    [$('.pair'), portrait, previousPair, tiles.portrait],
    [$('.scenery'), landscape, previousLand, tiles.landscape],
  );
  if (same && !targets.some(([el]) => el.querySelector('.look-proof'))) return;

  if (!same) {
    const decoded = Promise.all(files.map(file => ready(file, 'high')));
    if (modal.open) showFirstFrame(targets, current, decoded);
    await decoded;
    if (current !== revision) return;
  }

  arrival.cancel();
  stopPet();
  endPreview(true);
  const sceneChanged = prior.theme !== theme;
  const poseChanged = prior.style !== style || sceneChanged;
  const changing = new Set();
  // Let an in-progress first frame finish its own fade. Sharpen it in place
  // without an extra entrance or a second dip in opacity.
  for (const [el, file, before] of targets) {
    const tile = el.querySelector('.look-proof');
    if (tile) {
      el.style.removeProperty('background-image');
      if (tile.dataset.file !== file) {
        dissolve(el, tile);
      } else if (quiet()) {
        tile.remove();
      } else {
        tile.className = 'look-detail';
        const fade = tile.animate({ opacity: [1, 0] }, { duration: 240, easing: 'ease-in-out', fill: 'forwards' });
        fade.onfinish = fade.oncancel = () => tile.remove();
      }
    } else if (file !== before && (modal.open || !el.closest('#looks'))) {
      el.querySelector('.look-detail')?.remove();
      changing.add(el);
    }
  }
  if (poseChanged) {
    for (const a of nav) changing.add(a.firstElementChild);
    if (desk) changing.add(desk);
  }
  if (sceneChanged) changing.add($('#wardrobe .palette'));
  if (!onHome() && landscape !== previousLand) changing.add($('#inside'));
  const frames = quiet() ? [] : [...changing].filter(el => el.isConnected).map(el => [el, capture(el)]);
  for (const a of nav) freeze(a.firstElementChild);
  if (prior.style !== style) root.dataset.art = style;
  if (sceneChanged) root.dataset.skin = theme;
  setArt();
  if (!sceneChanged && desk?.isConnected) animateFrame(desk, 'writing', true);
  for (const [el, frame] of frames) dissolve(el, frame);
  if (sceneChanged) {
    matchBrowserColour();
    window.dispatchEvent(new Event('skin'));
  }
}
const { cycle, closeAppearance } = initAppearance(applyLook, warmLook, () => {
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
    else location.hash = 'home';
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
    scenery = $('.scenery'),
    ctx = canvas.getContext('2d');
  let theme = skin(), previousTheme;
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
    // Preserve the sky under the picker without repainting a full-size
    // canvas behind every intermediate frame of the preview.
    if (!quiet() && !modal.open) raf = requestAnimationFrame(draw);
    if (!resized && t - last < 33) return;
    last = t;
    ctx.clearRect(0, 0, w, h);
    // Snow and stars follow the same progress as the panorama beneath them.
    const fade = previousTheme && !modal.open && !quiet() && transitions.get(scenery)?.enter;
    const progress = fade ? fade.effect.getComputedTiming().progress ?? 1 : 1;
    if (progress < 1) particles(t, previousTheme, 1 - progress);
    else previousTheme = null;
    particles(t, theme, progress);
  }
  function particles(t, theme, opacity) {
    const snow = theme === 'north', glitter = theme === 'quest';
    if (theme === 'christmas') {
      // Large nearby flakes fall faster. Let the distant ones follow the same
      // breeze at a smaller scale, behind the figures and the lettering.
      const time = quiet() ? 0 : t / 1000;
      const wind = 18 * Math.sin(time * .42);
      ctx.fillStyle = '#fffaf2';
      for (const a of stars) {
        const depth = a.r / 1.37;
        const y = (a.y * h + time * (10 + depth * 30) * a.s) % (h + 8) - 4;
        const breeze = wind + 11 * Math.sin(a.p + time * a.s);
        const x = a.x * w + breeze * depth;
        ctx.globalAlpha = opacity * (.3 + .55 * depth) * Math.min(1, Math.max(0, y / 55));
        ctx.beginPath();
        ctx.arc(x, y, .45 + depth * depth * 1.85, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return;
    }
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
      ctx.globalAlpha = opacity * g;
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
  const redraw = () => draw(performance.now(), true);
  window.addEventListener('skin', () => {
    previousTheme = theme;
    theme = skin();
    redraw();
  });
  modal.addEventListener('close', redraw);
  size();
}
let dispose, routeVersion = 0;
async function route() {
  const version = ++routeVersion;
  if (version > 1) arrival.cancel();
  delete root.dataset.analyticsRoute;
  window.dispatchEvent(new Event('portfolio:route-start'));
  let [p, sub] = location.hash.slice(1).split('/');
  // Legacy résumé links lead straight to the printable document.
  if (p === 'cv' || (p === 'about' && ['cv', 'resume'].includes(sub))) return location.replace('/cv/');
  // Old chapter bookmarks now land on the profile.
  if (p === 'about' && sub) {
    sub = undefined;
    history.replaceState(null, '', '#' + p);
  }
  if (!Object.hasOwn(pages, p)) p = 'home';
  if (p === 'projects' && ['consulting', 'pellinore'].includes(sub)) {
    sub = 'glatisant';
    history.replaceState(null, '', '#projects/glatisant');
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
  document.title = pages[p];
  for (const a of nav) {
    if (a.dataset.route === p) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  if (p !== 'home') {
    inside.setAttribute('aria-busy', 'true');
    arrival.start();
    const image = first(p, sub);
    if (image) ready(image, 'high');
    try {
      const [{ mountPage }, feature] = await loadPages(p);
      if (version !== routeVersion) return;
      dispose = mountPage(p, sub, inside, animateFrame, feature);
    } catch (error) {
      if (version !== routeVersion) return;
      arrival.cancel();
      location.replace(p === 'writing' ? '/blog/' : '/' + p + '/');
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
  root.dataset.analyticsRoute = p;
  window.dispatchEvent(new Event('portfolio:route-ready'));
}
if (house) {
  window.addEventListener('hashchange', route);
  route();
  sky();
} else if (root.dataset.page === 'about') {
  function legacyLinks() {
    if (['#cv', '#resume'].includes(location.hash)) location.replace('/cv/');
  }
  legacyLinks();
  window.addEventListener('hashchange', legacyLinks);
  waitForArt('about');
  import('./jasper.js').then(({ about }) => about($('#inside'))).catch(() => {});
} else if (root.dataset.page === 'cv') {
  const print = $('#print');
  print.hidden = false;
  print.onclick = () => window.print();
} else if (root.dataset.page === 'writing') {
  waitForArt('writing');
  import('./writing.js').then(({ enhanceWriting }) => enhanceWriting($('#inside'), animateFrame)).catch(() => {});
} else if (root.dataset.page === 'projects') {
  const slug = location.pathname.split('/')[2];
  import('./pages.js').then(({ enhanceProjects }) => enhanceProjects($('#inside'), slug)).catch(() => {});
  waitForArt('projects', slug);
}
