// Measure the two responsive layouts once. Only transforms and opacity change
// between them, so neither text layout nor the sky canvas resizes every frame.
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const parts = [
  '#mast .signature-link', '#mast .cast a', '#wardrobe',
  '#home .horizon', '#home .ground', '#pet', '#home .callout',
  '#signature', '#home .location', '#home .outlets',
].join(',');
let running = [];

function measure(el) {
  const r = el.getBoundingClientRect();
  // The lettering fits its box uniformly. Use the actual ink width so that
  // wide and tall faces follow the same path without stretching.
  const art = el.id === 'signature' && el.querySelector('.name-art');
  const box = art && art.viewBox.baseVal;
  const width = box ? Math.min(r.width, art.getBoundingClientRect().height * box.width / box.height) : r.width;
  const land = el.classList.contains('horizon') && el.querySelector('.scenery');
  return {
    x: r.left + r.width / 2, y: r.top + r.height / 2, width, height: r.height,
    landRatio: land && land.getBoundingClientRect().height / r.height,
  };
}

function stop() {
  for (const animation of running) animation.cancel();
  running = [];
  root.classList.remove('reframing');
}
reduced.addEventListener('change', stop);
window.addEventListener('resize', stop);
window.addEventListener('hashchange', stop);

export function reframe(open) {
  const moving = root.dataset.page === 'home' && !reduced.matches && !!root.animate;
  const elements = moving ? Array.from(document.querySelectorAll(parts)) : [];
  // On a quick reversal, start at the on-screen positions, not the last target.
  const before = elements.map(measure);
  stop();
  if (open) root.dataset.picker = 'open';
  else delete root.dataset.picker;
  if (!moving) return;

  root.classList.add('reframing');
  const after = elements.map(measure);
  const css = getComputedStyle(root);
  const timing = {
    duration: parseFloat(css.getPropertyValue('--travel')),
    easing: css.getPropertyValue('--glide').trim(),
  };
  const play = (el, frames) => running.push(el.animate(frames, timing));
  const sheet = matchMedia('(max-width: 900px) and (orientation: portrait)').matches;
  elements.forEach((el, i) => {
    const a = before[i], b = after[i];
    if (!b.width || !b.height) return;
    const x = a.x - b.x, y = a.y - b.y;
    if (sheet && el.closest('.colophon')) {
      // The footer stays at the bottom of the phone until the sheet covers it.
      const start = open ? `translate(${x}px, ${y}px) scale(${a.width / b.width})` : 'none';
      play(el, {
        transform: [start, start], visibility: ['visible', 'visible'],
        opacity: open ? [1, 0, 0] : [0, 0, 1], offset: [0, open ? .22 : .78, 1],
      });
      return;
    }
    if (!a.width) {
      play(el, { opacity: [0, 1] });
      return;
    }
    // Phone navigation switches rows. Fade through the switch so the three
    // icons never fly across the faces in the middle of the page.
    if (el.matches('.cast a') && Math.abs(y) > innerHeight * .3) {
      const lift = Math.abs(y) * .19;
      const start = `translate(${x}px, ${y}px) scale(${a.width / b.width})`;
      play(el, [
        { transform: start, opacity: 1 },
        { transform: `translateY(${open ? -lift : 6}px) ` + start, opacity: 0, offset: open ? .25 : .45 },
        { transform: `translateY(${open ? 6 : -lift}px) scale(.94)`, opacity: 0, offset: open ? .55 : .75 },
        { transform: 'none', opacity: 1 },
      ]);
      return;
    }
    const sx = a.width / b.width;
    const sy = a.landRatio ? a.height / b.height : sx;
    play(el, [
      { transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})` },
      { transform: 'translate(0, 0) scale(1)' },
    ]);
    if (a.landRatio && b.landRatio) {
      play(el.querySelector('.scenery'), { scale: [`1 ${a.landRatio / b.landRatio}`, '1 1'] });
    }
  });
  const group = running;
  Promise.allSettled(group.map(a => a.finished)).then(() => {
    if (group === running) stop();
  });
}
