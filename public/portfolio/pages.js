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
    '"><span class="booktitle">' +
    b.name +
    '</span><div class="bookart"></div><span class="imprint"></span></div>'
  );
}
function projects(id, el) {
  const b = books.find((d) => d.id === id);
  if (!b) {
    el.innerHTML =
      '<div class="shelf">' +
      books
        .map(
          (t) =>
            '<a class="volume" href="#projects/' +
            t.id +
            '" aria-label="' +
            t.name +
            '">' +
            book(t) +
            '</a>',
        )
        .join('') +
      '</div>';
    for (const tile of el.querySelectorAll('.volume')) {
      const cover = tile.firstChild;
      tile.onpointermove = (e) => {
        if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const b = tile.getBoundingClientRect();
        cover.style.transform =
          'rotateY(' +
          ((e.clientX - b.left) / b.width - 0.5) * 24 +
          'deg) rotateX(' +
          (0.5 - (e.clientY - b.top) / b.height) * 18 +
          'deg) translateZ(22px)';
      };
      tile.onpointerleave = () => cover.style.removeProperty('transform');
    }
    return;
  }
  el.innerHTML =
    '<div class="project-open"><div class="bigbook">' +
    book(b) +
    '</div><article><a class="back" href="#projects">All projects</a><h1>' +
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
// About holds the current work, the journey, interests and the CV.
// The copy comes from the CMS pages, rendered once by Astro into templates.
function about(sub, el, animate) {
  const copy = (id) => document.getElementById(id)?.innerHTML || '';
  el.innerHTML =
    '<div class="about-flow">' +
    '<section id="now" class="about-now" aria-labelledby="now-heading"><div class="now-art"><div class="rail still" role="img" aria-label="Calen fitting a pair of sensors to a train"></div></div>' +
    '<div class="now-copy"><p class="kicker" id="now-heading">Now</p><h1>Calen Irwin</h1><div class="prose">' + copy('about-copy') + '</div>' +
    '<p class="chapters"><a class="link" href="#about/journey">Journey</a><a class="link" href="#about/interests">Interests</a><a class="link" href="#about/cv">CV</a></p></div></section>' +
    '<section id="journey" class="about-journey" aria-label="Journey"><p class="kicker chapter-title">Journey</p><div class="journey-mount"></div></section>' +
    '<section id="interests" class="about-interests" aria-label="Interests"><p class="kicker chapter-title">Interests</p><div class="interests-mount"></div></section>' +
    '<section id="cv" class="about-cv" aria-labelledby="cv-heading"><div class="cv-head"><p class="kicker">CV</p><h2 id="cv-heading">Calen Irwin</h2><p class="role">Senior AI Developer</p><div class="cvlinks">' +
    (scenes.download ? '<a class="link" href="' + escapeText(scenes.download) + '">PDF</a>' : '') +
    '<button class="link" id="print">Print</button><a class="link" href="https://www.linkedin.com/in/calen-b-irwin" target="_blank" rel="noopener noreferrer">LinkedIn</a></div></div>' +
    '<article class="prose">' + copy('cv-copy') + '</article></section></div>';
  el.querySelector('#print').onclick = () => window.print();
  for (const a of el.querySelectorAll('.chapters a')) a.onclick = (e) => {
    e.preventDefault();
    el.querySelector(a.hash.replace('#about/', '#')).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  animate(el.querySelector('.rail'), 'rail', true);
  const stop = ['now', 'journey', 'interests', 'cv'].includes(sub) ? undefined : sub;
  const closeJourney = atlas(stop, el.querySelector('.journey-mount'));
  const closeInterests = library(undefined, el.querySelector('.interests-mount'));
  return () => {
    closeJourney?.();
    closeInterests?.();
  };
}
export function mountPage(p, sub, el, animate) {
  if (p === 'about') return about(sub, el, animate);
  if (p === 'projects') return projects(sub, el);
  if (p === 'writing') return writing(sub, el, animate);
  if (p === 'library') return library(sub, el);
}
