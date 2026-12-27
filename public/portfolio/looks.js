// The same names, settings and lettering are used across the homepage and permanent URLs.
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));
const root = document.documentElement;
const looks = $('#looks');
const opener = $('#wardrobe');
const catalog = JSON.parse($('#appearance-options').textContent);
const { art, themes, fonts } = catalog;
const options = { style: art, theme: themes, font: fonts };
const defaults = { style: art[0].id, theme: catalog.defaultTheme, font: fonts[0].id };
const find = (axis, id) => options[axis].find((item) => item.id === id);
export const sceneryFor = id => find('style', id)?.scenery || id;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Don't queue entrances if the visitor is stepping through choices rapidly.
function reveal(el, offset, duration) {
  if (reduced.matches || !el.animate || !looks.open) return;
  el.getAnimations().filter(a => a.id === 'reveal').forEach(a => a.cancel());
  el.animate(
    { opacity: [.35, 1], translate: [offset, '0 0'] },
    { id: 'reveal', duration, easing: 'cubic-bezier(.2,.75,.22,1)' },
  );
}

export function initAppearance(applyLook, warmLook, beforeOpen) {
  const choice = { style: root.dataset.art, theme: root.dataset.skin, font: root.dataset.type };
  let savedChoice = { ...choice };
  let activeTab = 'style';
  let built = false;

  // The ink box of each shaped title is stored in 1000-em units. Use a single
  // text run so that the name has one colour and kerning survives at every size.
  function typeset(face) {
    const tr = face.matrix ? ' transform="' + face.matrix + '"' : '';
    const gap = 'letter-spacing:' + (face.track || 0) + 'px;word-spacing:' + (face.space || 0) + 'px;';
    const word = face.caps ? 'CALEN IRWIN' : 'Calen Irwin';
    return (
      '<svg class="name-art" viewBox="' +
      face.box +
      '" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet"><text x="0" y="0"' +
      tr +
      ' style="font-family:CI' +
      face.id +
      ';' +
      gap +
      '">' +
      word +
      '</text></svg>'
    );
  }
  async function lettering(el, face) {
    if (!el || el.dataset.face === face.id) return;
    el.dataset.face = face.id;
    const first = !el.firstElementChild;
    const family = '1em CI' + face.id;
    if (!first && document.fonts && !document.fonts.check(family, 'Calen Irwin')) {
      // Keep the existing name visible until the new font is ready.
      await document.fonts.load(family, 'Calen Irwin').catch(() => {});
      if (el.dataset.face !== face.id) return;
    }
    const previous = el.firstElementChild;
    el.innerHTML = typeset(face);
    if (first || !looks.open || reduced.matches) return;
    // Keep the baseline and the surrounding layout fixed during a font swap.
    const timing = { duration: 145, easing: 'ease-out' };
    previous.classList.add('old-lettering');
    el.firstElementChild.animate({ opacity: [0, 1] }, timing);
    el.append(previous);
    const fade = previous.animate({ opacity: [1, 0] }, { ...timing, fill: 'forwards' });
    fade.onfinish = fade.oncancel = () => previous.remove();
  }
  function showFace(id) {
    const face = find('font', id);
    const [, , w, h] = face.box.split(' ').map(Number);
    $('#home')?.style.setProperty('--name-aspect', String(w / h));
    lettering($('#signature .big-footer-name'), face);
    if (built) lettering($('#font-proof'), face);
    if (root.dataset.type !== id) root.dataset.type = id;
  }
  // The gallery and the phone tab share a single font list.
  function fontButton(b, face) {
    b.setAttribute('aria-label', face.name);
    b.innerHTML =
      '<span class="font-label">' +
      face.name +
      '</span>' +
      typeset(face) +
      '<svg class="chosen" width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 10.2 8 14.6 16.5 5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    b.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !e.buttons && (e.movementX || e.movementY) && looks.open)
        lettering($('#font-proof'), face);
    });
  }
  function revealFont() {
    const selected = $('#font-list [aria-pressed=true]');
    if (looks.open && selected?.getClientRects().length) {
      selected.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
  }
  function syncFonts() {
    const face = find('font', choice.font);
    if ($('#face-name').textContent !== face.name) {
      $('#face-name').textContent = face.name;
      $('#current-font').setAttribute('aria-label', face.name + ', browse fonts');
    }
    showFace(choice.font);
  }
  let returnToFont = 'all-fonts';
  function fontView(full, returnFocus = true) {
    const scroller = $('.looks-scroll');
    if (full) looks.style.setProperty('--pane-height', getComputedStyle(looks).height);
    else looks.style.removeProperty('--pane-height');
    looks.classList.toggle('font-view', full);
    $('#all-fonts').setAttribute('aria-expanded', String(full));
    scroller.scrollTop = 0;
    showFace(choice.font);
    if (returnFocus) reveal(scroller, full ? '12px 0' : '-12px 0', 230);
    if (full) {
      const chosen = $('#font-list [aria-pressed=true]');
      if (returnFocus) chosen.focus({ preventScroll: true });
      revealFont();
    } else if (returnFocus) {
      const opener = $('#' + returnToFont);
      opener.focus({ preventScroll: true });
      opener.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }
  function stepFont(delta, fromList = false) {
    const i = fonts.findIndex((f) => f.id === choice.font);
    choice.font = fonts[(i + delta + fonts.length) % fonts.length].id;
    sync();
    if (fromList) {
      $('#font-list [aria-pressed=true]').focus({ preventScroll: true });
      revealFont();
    }
  }
  function setupType() {
    for (const trigger of [$('#all-fonts'), $('#current-font')]) {
      trigger.onclick = () => {
        returnToFont = trigger.id;
        fontView(true);
      };
    }
    for (const [id, delta] of [['prev-font', -1], ['next-font', 1]]) {
      const arrow = $('#' + id);
      arrow.onclick = () => stepFont(delta);
      arrow.onpointerenter = arrow.onfocus = () => {
        const i = fonts.findIndex(f => f.id === choice.font);
        const face = fonts[(i + delta + fonts.length) % fonts.length];
        document.fonts?.load('1em CI' + face.id, 'Calen Irwin').catch(() => {});
      };
    }
    $('#back-settings').onclick = () => fontView(false);
    const list = $('#font-list');
    list.addEventListener('pointerleave', () => showFace(choice.font));
    $('#font-pane').addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const onList = list.contains(e.target);
      if (!onList && !$('#font-stepper').contains(e.target)) return;
      const i = fonts.findIndex((f) => f.id === choice.font);
      const steps = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowDown: 1,
        ArrowUp: -1,
        Home: -i,
        End: fonts.length - i - 1,
      };
      if (!Object.hasOwn(steps, e.key)) return;
      e.preventDefault();
      stepFont(steps[e.key], onList);
    });
    phone.addEventListener('change', () => {
      if (!looks.open) return;
      if (looks.classList.contains('font-view')) pickGroup('font');
      fontView(false, false);
      if (activeTab === 'font') revealFont();
    });
  }

  const tick =
    '<span class="tick" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3.2 8 3.1 3 6.5-6.4"/></svg></span>';
  function pickGroup(group) {
    const direction = Object.keys(options).indexOf(group) - Object.keys(options).indexOf(activeTab);
    activeTab = group;
    $$('#looks [data-part]').forEach((b) =>
      b.setAttribute('aria-pressed', String(group === b.dataset.part)),
    );
    $$('#looks section').forEach((p) => p.classList.toggle('active', p.id === group + '-pane'));
    $('#looks .looks-scroll').scrollTop = 0;
    if (direction && phone.matches)
      reveal($('.looks-scroll'), direction > 0 ? '12px 0' : '-12px 0', 220);
    if (group === 'font' && phone.matches) revealFont();
  }
  function summary() {
    return [
      find('style', choice.style).name + ' art style',
      find('theme', choice.theme).name + ' theme',
      find('font', choice.font).name + ' font',
    ].join(', ');
  }

  function sync({ save = true, source = 'selection', axis } = {}) {
    if (save) saveSelection(source, axis);
    for (const b of $$('#looks [data-axis]')) {
      const pressed = String(choice[b.dataset.axis] === b.dataset.value);
      if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed);
    }
    $$('#looks [data-part]').forEach((b) =>
      b.setAttribute(
        'aria-label',
        b.textContent + ', ' + find(b.dataset.part, choice[b.dataset.part]).name,
      ),
    );
    updateWardrobe();
    syncFonts();
    $('#look-status').textContent = summary();
    applyLook(choice, previewTiles());
  }
  function roll(b) {
    const dice = b.querySelector('.dice');
    if (!reduced.matches && dice?.animate) {
      dice.getAnimations().forEach((a) => a.cancel());
      dice.animate(
        [
          { transform: 'rotate(0) scale(1)' },
          { transform: 'translateY(-5px) rotate(185deg) scale(1.09)', offset: .46 },
          { transform: 'translateY(1px) rotate(371deg) scale(.96)', offset: .83 },
          { transform: 'translateY(0) rotate(360deg) scale(1)' },
        ],
        { duration: 440, easing: 'cubic-bezier(.25,.53,.36,1)' },
      );
    }
    for (const group of Object.keys(options)) {
      const list = options[group].filter((v) => v.id !== choice[group]);
      choice[group] = list[Math.floor(Math.random() * list.length)].id;
    }
    sync({ source: 'roll' });
    if (looks.classList.contains('font-view') || (phone.matches && activeTab === 'font')) revealFont();
  }
  const phone = matchMedia('(max-width:900px) and (orientation:portrait)');
  const hanger =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9.5 6.2a2.5 2.5 0 1 1 4.2 1.9c-.9.8-1.7 1-1.7 2.2v1.2m0 0-9.3 5.4c-1 .6-.6 2.1.6 2.1h17.4c1.2 0 1.6-1.5.6-2.1L12 11.5Z"/></svg>';

  // The original sheets end with the extra costumes. Chibi portraits
  // share a smaller strip and reuse an existing landscape in both previews.
  const originals = art.filter(item => !item.scenery);
  const chibis = art.filter(item => item.scenery);
  const landscapeIndex = item => originals.findIndex(a => a.id === (item.scenery || item.id));
  const tiles = new Map();
  const outfitCount = (style) => style.outfits?.length ?? 1;
  const artwork = (item, group) => {
    const theme = themes.indexOf(item);
    return group === 'theme' && theme > 0 ? originals.length + theme - 1 : Math.max(0, landscapeIndex(item));
  };
  function previewTiles() {
    const style = find('style', choice.style);
    const theme = find('theme', choice.theme);
    const scenery = theme === themes[0] ? landscapeIndex(style) : artwork(theme, 'theme');
    const tile = (sheet, index, columns = 4, rows = 4) => ({ sheet: 'styles/' + sheet, index, columns, rows });
    return {
      landscape: tile('scenery', scenery),
      portrait: chibis.includes(style) ? tile('chibi', chibis.indexOf(style), 3, 1)
        : tile('portraits', style === art[0] ? artwork(theme, 'theme') : landscapeIndex(style)),
    };
  }
  function makeTile(button, group, item) {
    const feature = group === 'style' && item === art[0];
    if (feature) button.classList.add('feature');
    const layers = feature ? ['before', 'after', 'main'] : ['main'];
    const frames = layers
      .map(
        (name) =>
          '<span class="layer ' +
          name +
          '"><span class="vista"></span><span class="sample"></span></span>',
      )
      .join('');
    button.innerHTML =
      '<span class="tile" aria-hidden="true"><span class="window">' +
      frames +
      '</span>' +
      tick +
      '</span>';
    if (chibis.includes(item)) {
      const sample = button.querySelector('.sample');
      sample.classList.add('chibi');
      sample.style.setProperty('--preview-x', chibis.indexOf(item) * 50 + '%');
    }
    tiles.set(button, { group, item, layers: Array.from(button.querySelectorAll('.layer')) });
  }
  function frame(layer, index, showFigure = true) {
    layer.style.setProperty('--cell-x', (index % 4) * 100 / 3 + '%');
    layer.style.setProperty('--cell-y', Math.floor(index / 4) * 100 / 3 + '%');
    layer.querySelector('.sample').hidden = !showFigure;
  }

  let shownStyle = '',
    shownTheme = '';
  function updateWardrobe() {
    if (shownStyle === choice.style && shownTheme === choice.theme) return;
    const style = find('style', choice.style);
    const full = outfitCount(style) > 1;
    $('#theme-pane').classList.toggle('has-outfits', full);
    if (shownStyle !== choice.style) $('#coverage').innerHTML = full ? hanger + 'Outfit and scenery' : 'Scenery only';
    $('#coverage').title = full
      ? 'The theme preview shows the outfit you’ll wear with Jasper.'
      : 'This art style uses one outfit across every setting.';
    for (const [button, { group, item, layers }] of tiles) {
      if (group === 'theme') {
        const index = item === themes[0] ? landscapeIndex(style) : artwork(item, 'theme');
        frame(layers[0], index, full);
        button.setAttribute(
          'aria-label',
          item.name + (full ? ', ' + style.name + ' outfit and scenery' : ', scenery only'),
        );
        button.title = item.name + (full ? ' outfit and scenery' : ' scenery');
      } else if (layers.length === 3) {
        const centre = find('theme', choice.theme);
        const others = themes.filter((t) => t !== centre);
        [others[0], others.at(-1), centre].forEach((t, i) => frame(layers[i], artwork(t, 'theme')));
      } else {
        if (!shownStyle) frame(layers[0], artwork(item, 'style'));
      }
    }
    shownStyle = choice.style;
    shownTheme = choice.theme;
  }

  // Only warm a deliberate hover, focus or press. Passing over the grid
  // shouldn't start downloads for every style the pointer crosses.
  let intent;
  function prepare(button, group, id) {
    const warm = () => {
      clearTimeout(intent);
      if (group === 'font') document.fonts?.load('1em CI' + id, 'Calen Irwin').catch(() => {});
      else warmLook({ ...choice, [group]: id });
    };
    button.onpointerenter = e => {
      if (e.pointerType === 'mouse') intent = setTimeout(warm, 65);
    };
    button.onpointerleave = () => clearTimeout(intent);
    button.onfocus = () => { if (button.matches(':focus-visible')) warm(); };
    button.onpointerdown = warm;
  }

  function makeOptions() {
    for (const [group, list] of Object.entries(options)) {
      const container = $('#' + group + '-pane .looks-grid');
      for (const opt of list) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'looks-option ' + group;
        b.dataset.value = opt.id;
        b.dataset.axis = group;
        if (group === 'font') fontButton(b, opt);
        else {
          makeTile(b, group, opt);
          const label = document.createElement('span');
          label.className = 'option-label';
          label.textContent = opt.name;
          b.append(label);
          if (group === 'style' && outfitCount(opt) > 1) {
            const count = outfitCount(opt);
            label.insertAdjacentHTML(
              'beforeend',
              '<span class="outfit-count">' + hanger + count + ' outfits</span>',
            );
            b.title = opt.name + ' has ' + count + ' outfits. Choose a theme to try them.';
          }
        }
        prepare(b, group, opt.id);
        b.onclick = () => {
          choice[group] = opt.id;
          sync({ axis: group });
          if (group === 'style' && outfitCount(opt) > 1 && phone.matches) {
            pickGroup('theme');
            $('#theme-pane [aria-pressed=true]').focus({ preventScroll: true });
          }
        };
        container.append(b);
      }
    }
    $$('#looks [data-part]').forEach((b) => (b.onclick = () => pickGroup(b.dataset.part)));
    $('#roll').onclick = (e) => roll(e.currentTarget);
    $('#reset').onclick = () => {
      const arrow = $('#reset svg');
      if (!reduced.matches && arrow.animate) {
        arrow.getAnimations().forEach(a => a.cancel());
        arrow.animate({ transform: ['rotate(0)', 'rotate(-360deg)'] },
          { duration: 390, easing: 'cubic-bezier(.25,.53,.36,1)' });
      }
      Object.assign(choice, defaults);
      sync({ source: 'reset' });
      if (looks.classList.contains('font-view') || (phone.matches && activeTab === 'font')) revealFont();
    };
    $('#looks .dismiss').onclick = closeAppearance;
  }
  function saveSelection(source = 'selection', axis) {
    const changed = Object.fromEntries(Object.entries(choice).filter(([axis, value]) => savedChoice[axis] !== value));
    savedChoice = { ...choice };
    if (Object.keys(changed).length) window.dispatchEvent(new CustomEvent('portfolio:appearance', { detail: { source, changed } }));
    try {
      // Reset follows the site default even after a seasonal change.
      if (source === 'reset') localStorage.removeItem('ci:skin');
      else if (changed.theme || axis === 'theme') localStorage.setItem('ci:skin', choice.theme);
      localStorage.setItem('ci:art', choice.style);
      localStorage.setItem('ci:type', choice.font);
    } catch {
      /* Keep the selection in memory if persistence is unavailable. */
    }
    const url = new URL(location.href);
    if (url.searchParams.has('type')) {
      url.searchParams.delete('type');
      history.replaceState(history.state, '', url);
    }
  }
  function openPicker() {
    if (looks.open) return;
    beforeOpen();
    if (!built) {
      makeOptions();
      setupType();
      built = true;
    }
    fontView(false, false);
    pickGroup('style');
    sync({ save: false });
    // Preserve the existing scrollbar space on long pages during scroll lock.
    if (innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable';
    opener.setAttribute('aria-expanded', 'true');
    looks.showModal();
    // Focus the dialog itself so pressing Enter again cannot reset a saved look.
    looks.focus({ preventScroll: true });
    $('.looks-scroll').scrollTop = 0;
  }
  function closeAppearance() {
    if (!looks.open) return;
    clearTimeout(intent);
    looks.close();
    root.style.removeProperty('scrollbar-gutter');
    opener.setAttribute('aria-expanded', 'false');
    // Hovering a font previews it without changing the selected font.
    showFace(choice.font);
    opener.focus({ preventScroll: true });
  }
  function cycle(dir) {
    if (looks.open) return;
    const index = themes.findIndex((t) => t.id === choice.theme);
    choice.theme = themes[(index + dir + themes.length) % themes.length].id;
    saveSelection('cycle');
    applyLook(choice, previewTiles());
  }
  opener.onclick = openPicker;
  looks.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (looks.classList.contains('font-view')) fontView(false);
    else closeAppearance();
  });
  looks.addEventListener('click', (e) => {
    if (e.target !== looks) return;
    const r = looks.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      closeAppearance();
  });
  looks.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'r' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      $('#roll').click();
    }
  });
  showFace(choice.font);
  return { cycle, closeAppearance };
}
