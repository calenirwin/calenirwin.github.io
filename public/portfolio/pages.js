import { atlas } from './atlas.js';
import { library } from './library.js';
import { writing } from './writing.js';
import { scenes, escapeText } from './content.js';
// Use the same rendered covers, copy and links as the standalone project pages.
const books = scenes.projects.map(({ id, name, project }) => {
  const template = document.getElementById('book-' + id)?.content;
  return {
    id: escapeText(id),
    name: escapeText(name),
    url: '/projects/' + encodeURIComponent(project || id) + '/',
    cover: template?.querySelector('.cover').outerHTML,
    summary: template?.querySelector('.project-summary').outerHTML,
  };
});
const carousel = { last: '' };
function projects(id, el) {
  if (!books.length) return;
  const b = books.find((d) => d.id === id);
  if (!b) {
    // A carousel of books: the chosen one faces you, the others turn away on either side.
    let current = Math.max(0, books.findIndex((t) => t.id === carousel.last));
    el.innerHTML =
      '<section class="carousel" aria-roledescription="carousel" aria-label="Projects"><div class="track">' +
      books
        .map(
          (t, i) =>
            '<a class="volume" href="' + t.url + '" data-project="' + t.id +
            '" aria-label="' +
            t.name +
            '" aria-roledescription="slide" data-i="' +
            i +
            '">' +
            t.cover +
            '</a>',
        )
        .join('') +
      '</div><div class="carousel-info"><div class="carousel-caption" aria-live="polite" aria-atomic="true"></div><div class="carousel-controls"><button class="prev" aria-label="Previous project"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m15 5-7 7 7 7"/></svg></button><div class="dots">' +
      books.map((t, i) => '<button aria-label="' + t.name + '" data-dot="' + i + '"></button>').join('') +
      '</div><button class="next" aria-label="Next project"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 5 7 7-7 7"/></svg></button></div></div></section>';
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
      dotEls.forEach((d, j) => d.setAttribute('aria-current', j === current ? 'true' : 'false'));
      const selected = books[current];
      caption.innerHTML =
        '<h2><a href="' + selected.url + '" data-project="' + selected.id + '">' + selected.name + '</a></h2>' + selected.summary;
    }
    tiles.forEach((tile, j) => {
      tile.onclick = (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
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
      const cover = tile.firstElementChild;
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
  carousel.last = b.id;
  el.innerHTML =
    '<div class="project-open"><a class="back project-back" href="/projects/" data-route="projects"><span aria-hidden="true">←</span> All projects</a>' +
    '<div class="bigbook">' + b.cover + '</div><article><h1>' + b.name + '</h1>' + b.summary + '</article></div>';
}
// About has three tabs, one at a time: the story beside its map, interests and the resume.
// The copy comes from the CMS pages, rendered once by Astro into templates.
const chapters = [
  ['story', 'Story'],
  ['interests', 'Interests'],
  ['resume', 'Resume'],
];
function about(sub, el, animate) {
  const copy = (id) => document.getElementById(id)?.innerHTML || '';
  if (sub === 'cv') sub = 'resume';
  // Everything else, old "now" and "journey" links included, opens the story; a stop's key opens it there.
  const chapter = chapters.some(([k]) => k === sub) ? sub : 'story';
  el.innerHTML =
    '<div class="about-tabs-wrap"><h1 class="visually-hidden">About</h1><nav class="tabs about-tabs" aria-label="About">' +
    chapters
      .map(([k, label]) => '<a href="#about/' + k + '"' + (k === chapter ? ' aria-current="true"' : '') + '>' + label + '</a>')
      .join('') +
    '</nav></div><div class="about-chapter"></div>';
  const view = el.querySelector('.about-chapter');
  if (chapter === 'story') {
    const leave = atlas(sub, view, copy('about-copy'));
    animate(view.querySelector('.rail'), 'rail', true);
    return leave;
  }
  if (chapter === 'interests') {
    view.classList.add('about-interests');
    return library(undefined, view);
  }
  view.innerHTML = copy('cv-copy');
  view.querySelector('#print').onclick = () => window.print();
}
export function mountPage(p, sub, el, animate) {
  if (p === 'about') return about(sub, el, animate);
  if (p === 'projects') return projects(sub, el);
  if (p === 'writing') return writing(sub, el, animate);
  if (p === 'library') return library(sub, el);
}
