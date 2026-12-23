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

// Story is a complete reading view on its own. Mount the map beside the
// existing chapters so a toggle doesn't rebuild them or lose the reader's place.
function story(view, sub) {
  const control = view.querySelector('.map-switch');
  const toggle = control.querySelector('button');
  const status = control.querySelector('[role=status]');
  const panel = view.querySelector('.story-map');
  const layout = view.querySelector('.story-layout');
  const sections = [...view.querySelectorAll('[data-stop]')];
  const stop = sections.find(el => el.dataset.stop === sub);
  if (stop) stop.scrollIntoView({ block: 'start' });
  control.hidden = false;
  let generation = 0, detach;
  function position() {
    const line = innerHeight * .5;
    const chapter = sections.find(el => el.getBoundingClientRect().bottom >= line) || sections.at(-1);
    return { chapter, top: chapter.getBoundingClientRect().top, start: scrollY < 30 };
  }
  function restore({ chapter, top, start }) {
    if (!start) window.scrollBy(0, chapter.getBoundingClientRect().top - top);
  }
  function hide() {
    ++generation;
    detach?.();
    detach = null;
    panel.hidden = true;
    layout.classList.remove('story');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.querySelector('span').textContent = 'Show map';
    status.textContent = '';
  }
  toggle.onclick = async () => {
    if (toggle.getAttribute('aria-expanded') === 'true') {
      const anchor = position();
      hide();
      restore(anchor);
      return;
    }
    const current = ++generation;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.querySelector('span').textContent = 'Hide map';
    status.textContent = 'Loading map…';
    try {
      const { atlas } = await import('./atlas.js');
      if (generation !== current) return;
      const anchor = position();
      layout.classList.add('story');
      panel.hidden = false;
      detach = atlas(anchor.chapter.dataset.stop, view);
      status.textContent = '';
      restore(anchor);
    } catch {
      if (generation !== current) return;
      hide();
      status.textContent = 'The map couldn’t load. You can keep reading.';
    }
  };
  if (sub === 'map') toggle.click();
  return () => { hide(); control.hidden = true; toggle.onclick = null; };
}

// Keep later illustrations off the network until they approach the viewport.
function illustrate(panel, animate) {
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.removeAttribute('data-later');
      observer.unobserve(target);
      if (target.classList.contains('rail')) animate(target, 'rail', true);
    }
  }, { rootMargin: '48px 0px' });
  panel.querySelectorAll('[data-later]').forEach(node => observer.observe(node));
  const rail = panel.querySelector('.rail:not([data-later])');
  if (rail) animate(rail, 'rail', true);
  return () => observer.disconnect();
}

function profile(view, sub) {
  const cv = view.querySelector('.credentials');
  cv.open = sub === 'resume' || sub === 'cv';
  if (cv.open) cv.scrollIntoView();
  const print = cv.querySelector('#print');
  print.hidden = false;
  print.onclick = () => window.print();
  const button = view.querySelector('.throw');
  const field = button.parentElement;
  button.hidden = false;
  let timer;
  button.onclick = () => {
    clearTimeout(timer);
    field.classList.remove('play');
    // Restart on the next style calculation, including a second throw mid-run.
    field.getBoundingClientRect();
    field.classList.add('play');
    timer = setTimeout(() => field.classList.remove('play'), 2660);
  };
  return () => {
    clearTimeout(timer);
    field.classList.remove('play');
    button.onclick = null;
  };
}

function about(sub, el, animate, feature) {
  const template = document.getElementById('about-page');
  if (template) el.replaceChildren(template.content.cloneNode(true));
  const key = sub?.replace(/^story-/, '');
  const chapter = key === 'interests' ? key :
    ['story', 'map', 'journey', 'now'].includes(key) || scenes.stops.some(s => s.key === key) ? 'story' : 'bio';
  document.documentElement.dataset.chapter = chapter;
  el.querySelectorAll('[data-tab]').forEach(a => {
    if (a.dataset.tab === chapter) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
  el.querySelectorAll('[data-panel]').forEach(panel => { panel.hidden = panel.id !== chapter; });
  const panel = el.querySelector('#' + chapter);
  if (chapter === 'interests') {
    panel.classList.add('about-chapter', 'about-interests');
    return feature.library(undefined, panel);
  }
  const stop = illustrate(panel, animate);
  const leave = chapter === 'story' ? story(panel, key) : profile(panel, sub);
  return () => { stop(); leave(); };
}

export function mountPage(p, sub, el, animate, feature) {
  if (p === 'about') return about(sub, el, animate, feature);
  if (p === 'projects') return projects(sub, el);
  if (p === 'writing') return feature.writing(sub, el, animate);
  if (p === 'library') return feature.library(sub, el);
}
