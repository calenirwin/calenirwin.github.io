import { mountPage } from './pages.js';
import { enhanceWriting } from './writing.js';
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const root = document.documentElement,
  skin = () => root.dataset.skin;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const quiet = () => motion.matches;
const house = $('#home'),
  nav = $$('.cast a'),
  stage = $('.stage'),
  modal = $('#themes'),
  pet = $('#pet');
// Real destinations remain usable without JavaScript or if the bundle fails.
const onHome = () => house && !house.hidden;
if (house) {
  for (const a of $$('[data-route]')) a.href = '#' + a.dataset.route;
  $('.exit').href = '#home';
  pet.disabled = false;
} else {
  for (const a of nav) {
    if (a.dataset.route !== 'writing') a.href = '/#' + a.dataset.route;
  }
  for (const a of $$('[data-project]')) a.href = '/#projects/' + a.dataset.project;
}
root.classList.add('interactive');
const themes = { dusk: 'Oxford', quest: 'Quest', north: 'North', coast: 'Sunset', folly: 'Camelot' };
const pages = {
  home: '',
  about: 'About',
  projects: 'Projects',
  writing: 'Writing',
};
const pic = (k) => '/portfolio/art/' + k + '.webp';
const cache = new Map();
function ready(k) {
  if (!cache.has(k)) {
    const i = new Image();
    i.src = pic(k);
    cache.set(
      k,
      i.decode().catch(() => {}),
    );
  }
  return cache.get(k);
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

function fit() {
  if (!house) return;
  const flex = $('.name'),
    w = $('.word');
  if (flex.clientWidth && w.offsetWidth) w.style.setProperty('--fit', Math.min(1, flex.clientWidth / w.offsetWidth));
}
if (house) {
  tick();
  setInterval(tick, 15000);
  document.fonts.ready.then(fit);
  document.fonts.addEventListener('loadingdone', fit);
  new ResizeObserver(fit).observe($('.name'));
  fit();
}
const idle = window.requestIdleCallback || ((f) => setTimeout(f, 600));
const petSheet = () => (skin() === 'dusk' ? 'boop' : skin() + 'pet');
if (house) idle(() => ready(petSheet()));
let audio,
  volume,
  playing = false,
  musicTimer,
  bar = 0;
function note(hz, amp, duration, delay = 0) {
  if (!playing) return;
  const t = audio.currentTime + delay,
    o = audio.createOscillator(),
    g = audio.createGain();
  o.type = 'sine';
  o.frequency.value = hz;
  o.connect(g);
  g.connect(volume);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(amp, t + Math.min(0.32, duration / 10));
  g.gain.exponentialRampToValueAtTime(0.00005, t + duration);
  o.start(t);
  o.stop(t + duration + 0.1);
}
function music() {
  if (!playing || document.hidden) return;
  const seq = [
    0, 7, 14, 16, 7, 12, 19, 14, -3, 4, 12, 16, 4, 12, 7, 14, -5, 2, 11, 14, 12, 7, 2, 11, -8, -1, 7, 11,
    14, 7, 4, 2,
  ];
  const rootNote = { dusk: 196, north: 146.83, quest: 220, coast: 233.08, folly: 174.61 }[skin()];
  const f = rootNote * Math.pow(2, seq[bar % seq.length] / 12);
  if (bar % 8 === 0) {
    note(f * 0.5, 0.045, 8);
    note(f * 1.5, 0.012, 5);
  }
  note(f * (bar % 3 === 1 ? 2 : 1), 0.024, 3.7);
  note(f * 2.002, 0.006, 3.1, 0.075);
  bar++;
}
$('#sound').onclick = async () => {
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  if (!volume) {
    volume = audio.createGain();
    volume.connect(audio.destination);
    volume.gain.value = 0;
  }
  await audio.resume();
  playing = !playing;
  volume.gain.setTargetAtTime(playing ? 0.78 : 0, audio.currentTime, 0.08);
  clearInterval(musicTimer);
  if (playing) {
    music();
    musicTimer = setInterval(music, 1110);
  }
  const btn = $('#sound');
  btn.setAttribute('aria-pressed', playing);
  btn.title = playing ? 'Stop music' : 'Play music';
  btn.setAttribute('aria-label', btn.title);
};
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
  rail: [
    [0, 220],
    [1, 180],
    [2, 310],
    [1, 160],
    [2, 220],
    [0, 130],
    [3, 1150],
    [0, 690],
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
  if (quiet()) {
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
    const cell =
      key !== 'pet' && key !== 'nook' && skin() !== 'dusk'
        ? (key === 'work' || key === 'rail' ? 2 : 0) + (frame >= 2 ? 1 : 0)
        : frame;
    el.style.backgroundPosition = xy[cell];
    clips.set(el, setTimeout(step, ms));
  }
  step();
}
function stopPet() {
  if (!pet) return;
  freeze($('.boop'));
  $('.boop').hidden = true;
  $('.pair').hidden = false;
  $('#love').replaceChildren();
  pet.classList.remove('busy');
}
function hearts() {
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
    $('#love').append(h);
    setTimeout(() => h.remove(), quiet() ? 900 : 2000);
  }
}
if (pet)
  pet.onclick = async () => {
    const file = petSheet();
    if (pet.classList.contains('busy')) return;
    pet.classList.add('busy');
    note(660, 0.04, 1.1);
    note(880, 0.05, 1.2, 0.18);
    if (quiet()) {
      hearts();
      setTimeout(stopPet, 900);
      return;
    }
    await ready(file);
    if (file !== petSheet() || house.hidden) return;
    const b = $('.boop');
    b.style.backgroundImage = 'url(' + pic(file) + ')';
    b.hidden = false;
    $('.pair').hidden = true;
    animateFrame(b, 'pet', false, stopPet);
    setTimeout(() => {
      if (pet.classList.contains('busy')) hearts();
    }, 700);
  };
const cast = $('.cast');
const projection = $('.projection');
let hover,
  leaveTimer,
  touchTimer,
  touchIndex = -1;

function releaseIcon() {
  clearTimeout(touchTimer);
  touchTimer = null;
  if (!hover) return;
  freeze(hover.firstElementChild);
  hover.classList.remove('held');
  hover = null;
}
function endPreview() {
  clearTimeout(leaveTimer);
  releaseIcon();
  if (projection?.firstElementChild) {
    freeze(projection.firstElementChild);
    projection.replaceChildren();
  }
  stage?.classList.remove('preview');
}
function preview(a) {
  clearTimeout(leaveTimer);
  if (hover === a || modal.open) return;
  releaseIcon();
  hover = a;
  const key = a.dataset.scene;
  a.classList.add('held');
  animateFrame(a.firstElementChild, key, true);
  if (onHome()) {
    // The same sprite stays mounted for the entire visit to the navigation.
    // Swapping its sheet preserves the entrance animation and keeps the portrait hidden.
    const large = projection.firstElementChild || document.createElement('span');
    large.className = 'still ' + key;
    if (!large.parentNode) projection.append(large);
    stage.classList.add('preview');
    animateFrame(large, key, true);
  }
  note([392, 493.88, 587.33, 659.25, 783.99][nav.indexOf(a)], 0.035, 1.4);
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
nav.forEach((a, i) => {
  a.onpointerenter = (e) => {
    if (e.pointerType === 'mouse') preview(a);
  };
  a.onfocus = () => {
    if (a.matches(':focus-visible')) preview(a);
  };
  a.onpointerdown = (e) => {
    touchIndex = e.pointerType === 'touch' ? i : -1;
  };
  a.onclick = (e) => {
    if (touchIndex === i && e.detail && onHome() && !quiet()) {
      if (hover === a && touchTimer) {
        endPreview();
        return;
      }
      e.preventDefault();
      preview(a);
      touchIndex = -1;
      clearTimeout(touchTimer);
      touchTimer = setTimeout(() => (location.hash = a.hash), 810);
    }
  };
});
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.cast')) endPreview();
});
motion.addEventListener('change', () => {
  endPreview();
  stopPet();
  if (!quiet() && !$('#inside').hidden && $('#inside .rail'))
    animateFrame($('#inside .rail'), 'rail', true);
});
$('.skip-link').onclick = (e) => {
  e.preventDefault();
  $('#main').focus();
};
function cue() {
  if (onHome() && !quiet() && !document.hidden && !hover && !modal.open) {
    const a = nav[cue.n++ % nav.length];
    animateFrame(a.firstElementChild, a.dataset.scene);
  }
}
cue.n = 0;
if (house) {
  setTimeout(cue, 1200);
  setInterval(cue, 4900);
}
function selectType(style) {
  root.dataset.type = style;
  for (const button of $$('[data-type-option]'))
    button.setAttribute('aria-pressed', button.dataset.typeOption === style);
  fit();
  requestAnimationFrame(fit);
}
function skinUI() {
  selectType(root.dataset.type);
  $('.choices').innerHTML = Object.keys(themes)
    .map(
      (k) =>
        '<button data-option="' +
        k +
        '" aria-pressed="' +
        (k === skin()) +
        '"><img alt="" width="160" height="160" src="' +
        pic('nav/theme-' + (k === 'dusk' ? 'sculpt' : k)) +
        '"><span>' +
        themes[k] +
        '</span></button>',
    )
    .join('');
}
let skinRequest = 0;
async function dress(k) {
  if (!Object.hasOwn(themes, k)) return;
  const token = ++skinRequest;
  if (k === skin()) {
    modal.close();
    return;
  }
  const opt = $('[data-option="' + k + '"]');
  if (opt) {
    for (const b of $$('.choices button')) b.removeAttribute('aria-busy');
    opt.setAttribute('aria-busy', 'true');
  }
  await Promise.all([
    ready(k === 'dusk' ? 'sculpt' : k),
    ready(k === 'dusk' ? 'dusk' : k + 'land'),
    ...(k === 'dusk' ? ['atlas', 'work', 'writing'] : [k + '0', k + '1']).map((n) => ready('nav/' + n)),
  ]);
  if (token !== skinRequest) return;
  modal.close();
  stopPet();
  endPreview();
  for (const a of nav) freeze(a.firstElementChild);
  root.dataset.skin = k;
  if ($('#inside .rail')) animateFrame($('#inside .rail'), 'rail', true);
  try {
    localStorage.setItem('ci:skin', k);
  } catch {}
  $('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--paper').trim();
  fit();
  requestAnimationFrame(fit);
  if (house) idle(() => ready(petSheet()));
  if (onHome() && !quiet())
    for (const el of [$('.horizon'), $('.pair')])
      el.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 470, easing: 'ease-out' });
  window.dispatchEvent(new Event('skin'));
  note(523, 0.05, 1.4);
  note(783.99, 0.035, 1.4, 0.1);
}
$('#wardrobe').onclick = () => {
  endPreview();
  skinUI();
  modal.showModal();
  $('#wardrobe').setAttribute('aria-expanded', 'true');
  $('.choices button[aria-pressed=true]').focus();
};

$('.close').onclick = () => modal.close();
modal.onclick = (e) => {
  const typeButton = e.target.closest('[data-type-option]');
  if (typeButton) {
    const style = typeButton.dataset.typeOption;
    selectType(style);
    try {
      localStorage.setItem('ci:type', style);
    } catch {}
    if (location.search.includes('type='))
      history.replaceState(null, '', location.pathname + location.hash);
    modal.close();
    return;
  }
  let btn = e.target.closest('[data-option]');
  if (btn) dress(btn.dataset.option);
  if (e.target === modal) {
    let b = modal.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      modal.close();
  }
};
modal.onclose = () => {
  skinRequest++;
  $('#wardrobe').setAttribute('aria-expanded', 'false');
};
function cycle(dir) {
  const ids = Object.keys(themes);
  dress(ids[(ids.indexOf(skin()) + ids.length + dir) % ids.length]);
}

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
  if (onHome() && !e.altKey && !e.metaKey && !e.ctrlKey && ['ArrowLeft', 'ArrowRight'].includes(e.key))
    cycle(e.key === 'ArrowRight' ? 1 : -1);
});
document.addEventListener('pointermove', (e) => {
  if (!onHome() || quiet() || e.pointerType !== 'mouse') return;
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
    stars = Array.from({ length: Math.min(210, 100 + w / 18) }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      p: Math.random() * 6.28,
      r: Math.random() * 1.15 + 0.22,
      s: 0.35 + Math.random() * 0.7,
      i,
    }));
    draw(0);
  }
  function draw(t) {
    cancelAnimationFrame(raf);
    if (house.hidden || document.hidden || !w) return;
    if (!quiet()) raf = requestAnimationFrame(draw);
    if (t && t - last < 33) return;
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
let dispose;
function route() {
  let [p, sub] = location.hash.slice(1).split('/');
  // CV and Library are now chapters of About. Keep their old links working.
  if (p === 'cv' || (p === 'library' && sub !== 'listen')) {
    sub = p === 'cv' ? 'cv' : 'interests';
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
  if (modal.open) modal.close();
  root.dataset.page = p;
  if (listening && playing) $('#sound').click();
  $('#sound').hidden = listening;
  house.hidden = p !== 'home';
  const inside = $('#inside');
  inside.hidden = p === 'home';
  inside.replaceChildren();
  const label = listening ? 'About' : pages[p];
  $('#pageTitle').textContent = label;
  document.title = (label ? label + ' · ' : '') + 'Calen Irwin';
  for (const a of nav) {
    if (a.hash === '#' + (listening ? 'about' : p)) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  if (p === 'home') {
    fit();
  } else dispose = mountPage(p, sub, inside, animateFrame);
  if (p === 'about' && sub) {
    const chapter = ['now', 'journey', 'interests', 'cv'].includes(sub) ? sub : 'journey';
    requestAnimationFrame(() => inside.querySelector('#' + chapter)?.scrollIntoView());
  }
  const article = inside.querySelector('[data-experiment] h1');
  if (article) document.title = article.textContent + ' · Calen Irwin';
  if (location.hash) $('#main').focus({ preventScroll: true });
}
if (house) {
  window.addEventListener('hashchange', route);
  route();
  sky();
} else if (root.dataset.page === 'writing') {
  enhanceWriting($('#inside'), animateFrame);
}
