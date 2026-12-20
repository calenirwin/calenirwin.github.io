import { atlas } from './atlas.js';
import { library } from './library.js';
import { writing } from './writing.js';
import { scenes, safeFields, escapeText } from './content.js';
const actions = new Map([
  ['dumb-gull', {}],
  ['hnef', { href: '/projects/hnefatafl/', link: 'Project and demo' }],
  ['consulting', { href: 'https://www.linkedin.com/in/calen-b-irwin', link: 'Connect on LinkedIn' }],
]);
const books = scenes.projects.filter(p => actions.has(p.id))
  .map(p => ({ ...safeFields(p), ...actions.get(p.id) }));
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
      '<div class="project-index"><nav aria-label="More projects"><a href="/breadcrumbs/">Breadcrumbs</a><a href="/bulletin/">Bulletin</a><a href="/projects/">Project index</a></nav><div class="shelf">' +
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
      '</div></div>';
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
      ? '<a class="link" href="' + b.href + '" target="_blank" rel="noopener noreferrer">' + b.link + '</a>'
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
function cv(el, animate) {
  el.innerHTML =
    '<div class="cv-page"><aside><div class="rail still" role="img" aria-label="Calen adjusting a pair of train sensors with Jasper beside him"></div><h1>Calen Irwin</h1><p>Senior AI Developer</p><div class="cvlinks">' +
    (scenes.download ? '<a class="link" href="' + escapeText(scenes.download) + '">PDF</a>' : '') +
    '<button class="link" id="print">Print CV</button><a class="link" href="https://www.linkedin.com/in/calen-b-irwin" target="_blank" rel="noopener noreferrer">LinkedIn</a></div></aside>' +
    '<article><h2>Experience</h2>' +
    '<h3>Hitachi Rail</h3><span>Senior AI Developer · Toronto</span>' +
    '<p>I work on train autonomy, from designing the data collection system to testing the sensors and software together. I lead a team in the advanced algorithms group and teach internal courses on generative AI.</p>' +
    '<h3>Ontario Ministry of Natural Resources and Forestry</h3><span>Intern · Peterborough</span><p>I worked on information systems for provincial biologists and park staff.</p>' +
    '<h2>Education</h2><h3>Queen’s University</h3><span>MSc, Computer Science · Kingston</span><p>Research in anomaly detection. A reinforcement learning project with Tindur Sigurdason led to Hnefatafl.</p>' +
    '<h3>Trent University</h3><span>Honours BCS · Peterborough</span>' +
    '<h2>Languages</h2><p>Python, C++, C and Bash</p></article></div>';
  el.querySelector('#print').onclick = () => window.print();
  animate(el.querySelector('.rail'), 'rail', true);
}
export function mountPage(p, sub, el, animate) {
  if (p === 'about') return atlas(sub, el);
  if (p === 'projects') return projects(sub, el);
  if (p === 'writing') return writing(sub, el);
  if (p === 'library') return library(sub, el);
  if (p === 'cv') return cv(el, animate);
}
