// The same server-rendered figures are linked individually without JavaScript.
export function enhanceProjects(el, id) {
  const carousel = el.querySelector('.carousel');
  if (!carousel) return;
  const track = carousel.querySelector('.track');
  const tiles = [...track.querySelectorAll('a[data-project]')];
  if (tiles.length < 2) return;
  const names = tiles.map(tile => tile.nextElementSibling.querySelector('h2').textContent);
  const count = tiles.length;
  let index = Math.max(0, tiles.findIndex(tile => tile.dataset.project === id));
  carousel.setAttribute('aria-roledescription', 'carousel');
  const status = document.createElement('span');
  status.className = 'visually-hidden';
  status.setAttribute('aria-live', 'polite');
  carousel.append(status);

  function show(next, focus = false) {
    if (next !== index) carousel.classList.add('cycling');
    index = (next + count) % count;
    tiles.forEach((tile, i) => {
      let offset = i - index;
      if (offset > count / 2) offset -= count;
      if (offset < -count / 2) offset += count;
      tile.parentElement.hidden = Math.abs(offset) > 1;
      tile.classList.toggle('departing', !!offset && tile.classList.contains('front'));
      tile.classList.toggle('front', !offset);
      tile.style.setProperty('--side', offset);
      tile.nextElementSibling.setAttribute('aria-hidden', String(offset !== 0));
      if (offset) {
        tile.setAttribute('role', 'button');
        tile.setAttribute('aria-label', 'Show ' + names[i]);
      } else {
        tile.removeAttribute('role');
        tile.setAttribute('aria-label', names[i] + ' (opens in a new tab)');
      }
    });
    if (focus) tiles[index].focus({ preventScroll: true });
    else status.textContent = names[index] + ', ' + (index + 1) + ' of ' + count;
  }
  show(index);
  carousel.classList.add('enhanced');

  let start, blockClick = false;
  track.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    blockClick = false;
    start = { x: event.clientX, y: event.clientY };
    // Capture on the actual link so a tap retains its normal browser behaviour.
    event.target.closest('a')?.setPointerCapture(event.pointerId);
  });
  track.addEventListener('pointercancel', () => { start = null; });
  track.addEventListener('pointerup', event => {
    if (!start || !event.isPrimary) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    start = null;
    if (Math.abs(dx) < 32 || Math.abs(dx) <= Math.abs(dy)) return;
    blockClick = true;
    show(index + (dx < 0 ? 1 : -1));
  });
  tiles.forEach((tile, i) => {
    tile.addEventListener('click', event => {
      if (blockClick && event.detail) {
        event.preventDefault();
        blockClick = false;
        return;
      }
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      // A second tap on a neighbour can land on its link while the browser
      // window is still travelling to centre. Don't open a tab from that tap.
      if (i === index) {
        if (event.detail && tile.getAnimations().some(animation =>
          animation.transitionProperty === 'transform' && animation.effect.getComputedTiming().progress < .8
        )) event.preventDefault();
        return;
      }
      event.preventDefault();
      show(i);
    });
    tile.addEventListener('keydown', event => {
      if (i !== index && event.key === ' ') {
        event.preventDefault();
        show(i, true);
      }
    });
  });

  function onKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented ||
      !(track.contains(event.target) || [document.body, document.getElementById('main')].includes(event.target))) return;
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    show(index + (event.key === 'ArrowRight' ? 1 : -1), true);
  }
  document.addEventListener('keydown', onKey);
  return () => document.removeEventListener('keydown', onKey);
}

export function mountPage(p, sub, el, animate, feature) {
  if (p === 'about') return feature.about(el);
  if (p === 'projects') {
    el.append(document.getElementById('projects-page').content.cloneNode(true));
    return enhanceProjects(el, sub);
  }
  if (p === 'writing') return feature.writing(sub, el, animate);
}
