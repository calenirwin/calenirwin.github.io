import { atlas } from './atlas.js';
import { library } from './library.js';
import { writing } from './writing.js';
import { scenes, safeFields, escapeText } from './content.js';
const actions = new Map([
  ['dumb-gull', {}],
  ['hnef', { href: '/projects/hnefatafl/', link: 'Project and demo' }],
  ['pellinore', { href: 'https://www.linkedin.com/in/calen-b-irwin', link: 'Connect on LinkedIn' }],
]);
const books = scenes.projects
  .filter((p) => actions.has(p.id))
  .map((p) => ({ ...safeFields(p), ...actions.get(p.id) }));
function book(b) {
  return (
    '<div class="cover ' +
    b.id +
    '"><span class="spine" aria-hidden="true"></span><span class="frame" aria-hidden="true"></span><span class="booktitle">' +
    b.name +
    '</span><div class="bookart"></div><span class="imprint"></span><span class="ribbon" aria-hidden="true"></span></div>'
  );
}
const carousel = { last: '' };
function projects(id, el) {
  const b = books.find((d) => d.id === id);
  if (!b) {
    // A carousel of books: the chosen one faces you, the others turn away on either side.
    let current = Math.max(0, books.findIndex((t) => t.id === carousel.last));
    el.innerHTML =
      '<section class="carousel" aria-roledescription="carousel" aria-label="Projects"><div class="track">' +
      books
        .map(
          (t, i) =>
            '<a class="volume" href="#projects/' +
            t.id +
            '" aria-label="' +
            t.name +
            '" aria-roledescription="slide" data-i="' +
            i +
            '">' +
            book(t) +
            '</a>',
        )
        .join('') +
      '</div><div class="carousel-caption" aria-live="polite"></div><div class="carousel-controls"><button class="prev" aria-label="Previous project"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m15 5-7 7 7 7"/></svg></button><div class="dots">' +
      books.map((t, i) => '<button aria-label="' + t.name + '" data-dot="' + i + '"></button>').join('') +
      '</div><button class="next" aria-label="Next project"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 5 7 7-7 7"/></svg></button></div></section>';
    const tiles = [...el.querySelectorAll('.volume')],
      caption = el.querySelector('.carousel-caption'),
      dotEls = [...el.querySelectorAll('[data-dot]')];
    function show(i) {
      current = (i + books.length) % books.length;
      carousel.last = books[current].id;
      tiles.forEach((t, j) => {
        let o = j - current;
        if (o > books.length / 2) o -= books.length;
        if (o < -books.length / 2) o += books.length;
        t.style.setProperty('--o', o);
        t.classList.toggle('front', o === 0);
        t.tabIndex = o === 0 ? 0 : -1;
        t.setAttribute('aria-hidden', o !== 0);
      });
      dotEls.forEach((d, j) => d.setAttribute('aria-current', j === current));
      caption.innerHTML = '<h2>' + books[current].name + '</h2><p>' + books[current].body + '</p><a class="link" href="#projects/' + books[current].id + '">Open</a>';
    }
    tiles.forEach((tile, j) => {
      tile.onclick = (e) => {
        if (carousel.swiped) {
          e.preventDefault();
          carousel.swiped = false;
          return;
        }
        if (j !== current) {
          e.preventDefault();
          show(j);
        }
      };
      const cover = tile.firstChild;
      tile.onpointermove = (e) => {
        if (j !== current || e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const r = tile.getBoundingClientRect();
        cover.style.transform =
          'rotateY(' + ((e.clientX - r.left) / r.width - 0.5) * 20 + 'deg) rotateX(' + (0.5 - (e.clientY - r.top) / r.height) * 14 + 'deg) translateZ(22px)';
      };
      tile.onpointerleave = () => cover.style.removeProperty('transform');
    });
    el.querySelector('.prev').onclick = () => show(current - 1);
    el.querySelector('.next').onclick = () => show(current + 1);
    dotEls.forEach((d, j) => (d.onclick = () => show(j)));
    const track = el.querySelector('.track');
    let x0 = null;
    track.addEventListener('pointerdown', (e) => (x0 = e.clientX));
    track.addEventListener('pointerup', (e) => {
      if (x0 !== null && Math.abs(e.clientX - x0) > 45) {
        carousel.swiped = true;
        setTimeout(() => (carousel.swiped = false), 400);
        show(current + (e.clientX < x0 ? 1 : -1));
      }
      x0 = null;
    });
    el.querySelector('.carousel').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        show(current + (e.key === 'ArrowRight' ? 1 : -1));
        tiles[current].focus();
      }
    });
    show(current);
    return;
  }
  el.innerHTML =
    '<div class="project-open"><a class="back project-back" href="#projects"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>All projects</a><div class="bigbook">' +
    book(b) +
    '</div><article><h1>' +
    b.name +
    '</h1><p>' +
    b.body +
    '</p><h2>' +
    b.meta +
    '</h2><p>' +
    b.end +
    '</p>' +
    (b.href
      ? '<a class="link" href="' +
        b.href +
        (b.href.startsWith('/') ? '">' : '" target="_blank" rel="noopener noreferrer">') +
        b.link +
        '</a>'
      : '<button id="catch" class="link">Open a sample catch</button><section id="example" hidden><h2>One game, two questions</h2><p>Could two people play the same board position from opposite sides, then compare the moves they thought were obvious?</p><a class="link" href="/projects/">Explore projects</a></section>') +
    '</article></div>';
  const more = el.querySelector('#catch');
  if (more)
    more.onclick = () => {
      more.hidden = true;
      const s = el.querySelector('#example');
      s.hidden = false;
      s.scrollIntoView({ block: 'nearest' });
    };
}
// About has three chapters, one at a time: About (with the resume nested under it), interests and the journey map.
// The copy comes from the CMS pages, rendered once by Astro into templates.
const chapters = [
  ['now', 'About'],
  ['interests', 'Interests'],
  ['journey', 'Journey'],
];
function about(sub, el, animate) {
  const copy = (id) => document.getElementById(id)?.innerHTML || '';
  const stop = scenes.stops.some((s) => s.key === sub) ? sub : undefined;
  if (sub === 'cv') sub = 'resume';
  const chapter = stop ? 'journey' : sub === 'resume' || chapters.some(([k]) => k === sub) ? sub : 'now';
  const top = chapter === 'resume' ? 'now' : chapter;
  el.innerHTML =
    '<div class="about-tabs-wrap"><h1 class="visually-hidden">About</h1><nav class="tabs about-tabs" aria-label="About">' +
    chapters
      .map(([k, label]) => '<a href="#about/' + k + '"' + (k === top ? ' aria-current="true"' : '') + '>' + label + '</a>')
      .join('') +
    '</nav>' +
    (top === 'now'
      ? '<nav class="subtabs" aria-label="About me"><a href="#about/now"' +
        (chapter === 'now' ? ' aria-current="true"' : '') +
        '>Story</a><a href="#about/resume"' +
        (chapter === 'resume' ? ' aria-current="true"' : '') +
        '>Resume</a></nav>'
      : '') +
    '</div><div class="about-chapter"></div>';
  const view = el.querySelector('.about-chapter');
  if (chapter === 'now') {
    view.innerHTML =
      '<section class="about-now"><div class="now-art"><div class="rail still" role="img" aria-label="Calen fitting a pair of sensors to a train"></div></div>' +
      '<div class="now-copy"><div class="prose">' + copy('about-copy') + '</div></div></section>';
    animate(view.querySelector('.rail'), 'rail', true);
    return;
  }
  if (chapter === 'journey') return atlas(stop, view);
  if (chapter === 'interests') {
    view.classList.add('about-interests');
    return library(undefined, view);
  }
  view.innerHTML =
    '<section class="about-cv"><div class="cv-head"><p class="print-name">Calen Irwin</p><p class="role">Senior AI Developer</p><div class="cvlinks">' +
    (scenes.download ? '<a class="link" href="' + escapeText(scenes.download) + '">PDF</a>' : '') +
    '<button class="link" id="print">Print</button><a class="link" href="https://www.linkedin.com/in/calen-b-irwin" target="_blank" rel="noopener noreferrer">LinkedIn</a></div></div>' +
    '<article class="prose">' + copy('cv-copy') + '</article></section>';
  view.querySelector('#print').onclick = () => window.print();
}
export function mountPage(p, sub, el, animate) {
  if (p === 'about') return about(sub, el, animate);
  if (p === 'projects') return projects(sub, el);
  if (p === 'writing') return writing(sub, el, animate);
  if (p === 'library') return library(sub, el);
}
