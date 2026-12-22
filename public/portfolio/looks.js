// The same names, settings and lettering are used across the homepage and permanent URLs.
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));
const root = document.documentElement;
const looks = $('#looks');
const opener = $('#wardrobe');
const catalog = JSON.parse($('#appearance-options').textContent);
const { art, themes, fonts } = catalog;
const options = { style: art, theme: themes, font: fonts };
const defaults = { style: art[0].id, theme: themes[0].id, font: fonts[0].id };
const find = (axis, id) => options[axis].find((item) => item.id === id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export function initAppearance(applyLook, beforeOpen) {
  let current = { style: root.dataset.art, theme: root.dataset.skin, font: root.dataset.type };
  let choice = { ...current };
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
  function showFace(id) {
    const face = find('font', id);
    const signature = $('#signature .big-footer-name');
    if (signature && signature.dataset.face !== id) {
      signature.innerHTML = typeset(face);
      signature.dataset.face = id;
    }
    root.dataset.type = id;
  }
  // Single font list, shared between the large drawer and the phone tab.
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
        showFace(face.id);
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
    const proof = $('#font-proof');
    if (proof.dataset.face !== choice.font) {
      proof.innerHTML = typeset(face);
      proof.dataset.face = choice.font;
      $('#face-name').textContent = face.name;
      $('#current-font').setAttribute('aria-label', face.name + ', browse fonts');
    }
    showFace(choice.font);
  }
  let returnToFont = 'all-fonts';
  function fontView(full, returnFocus = true) {
    const scroller = $('.looks-scroll');
    looks.classList.toggle('font-view', full);
    $('#all-fonts').setAttribute('aria-expanded', String(full));
    scroller.scrollTop = 0;
    showFace(choice.font);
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
    $('#prev-font').onclick = () => stepFont(-1);
    $('#next-font').onclick = () => stepFont(1);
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
    activeTab = group;
    $$('#looks [data-part]').forEach((b) =>
      b.setAttribute('aria-pressed', String(group === b.dataset.part)),
    );
    $$('#looks section').forEach((p) => p.classList.toggle('active', p.id === group + '-pane'));
    $('#looks .looks-scroll').scrollTop = 0;
    if (group === 'font' && phone.matches) revealFont();
  }
  function summary() {
    return [
      find('style', choice.style).name + ' art style',
      find('theme', choice.theme).name + ' theme',
      find('font', choice.font).name + ' font',
    ].join(', ');
  }

  function sync() {
    $$('#looks [data-axis]').forEach((b) =>
      b.setAttribute('aria-pressed', String(choice[b.dataset.axis] === b.dataset.value)),
    );
    $$('#looks [data-part]').forEach((b) =>
      b.setAttribute(
        'aria-label',
        b.textContent + ', ' + find(b.dataset.part, choice[b.dataset.part]).name,
      ),
    );
    updateWardrobe();
    syncFonts();
    $('#look-status').textContent = summary();
    applyLook(choice);
  }
  function roll(b) {
    const dice = b.querySelector('.dice');
    if (!reduced.matches && dice?.animate) {
      dice.getAnimations().forEach((a) => a.cancel());
      dice.animate(
        [
          { transform: 'rotate(0) scale(1)' },
          { transform: 'rotate(200deg) scale(.75)' },
          { transform: 'rotate(360deg) scale(1)' },
        ],
        { duration: 385, easing: 'cubic-bezier(.22,.65,.26,1)' },
      );
    }
    for (const group of Object.keys(options)) {
      const list = options[group].filter((v) => v.id !== choice[group]);
      choice[group] = list[Math.floor(Math.random() * list.length)].id;
    }
    sync();
    if (looks.classList.contains('font-view') || (phone.matches && activeTab === 'font')) revealFont();
  }
  const phone = matchMedia('(max-width:900px) and (orientation:portrait)');
  const hanger =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9.5 6.2a2.5 2.5 0 1 1 4.2 1.9c-.9.8-1.7 1-1.7 2.2v1.2m0 0-9.3 5.4c-1 .6-.6 2.1.6 2.1h17.4c1.2 0 1.6-1.5.6-2.1L12 11.5Z"/></svg>';

  // Both thumbnail sheets contain the eleven base styles, then the four
  // additional costumes in theme order. Full-size images load on selection.
  const tiles = new Map();
  const outfitCount = (style) => style.outfits?.length ?? 1;
  const artwork = (item, group) => {
    const theme = themes.indexOf(item);
    return group === 'theme' && theme > 0 ? art.length + theme - 1 : Math.max(0, art.indexOf(item));
  };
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
    tiles.set(button, { group, item, layers: Array.from(button.querySelectorAll('.layer')) });
  }
  function frame(layer, index, showFigure = true) {
    layer.style.setProperty('--cell-x', (index % 5) * 25 + '%');
    layer.style.setProperty('--cell-y', Math.floor(index / 5) * 50 + '%');
    layer.querySelector('.sample').hidden = !showFigure;
  }

  let shownStyle = '',
    shownTheme = '';
  function updateWardrobe() {
    if (shownStyle === choice.style && shownTheme === choice.theme) return;
    const style = find('style', choice.style);
    const full = outfitCount(style) > 1;
    $('#theme-pane').classList.toggle('has-outfits', full);
    $('#coverage').innerHTML = full ? hanger + 'Outfit and scenery' : 'Scenery only';
    $('#coverage').title = full
      ? 'The theme preview shows the outfit you’ll wear with Jasper.'
      : 'This art style uses one outfit across every setting.';
    for (const [button, { group, item, layers }] of tiles) {
      if (group === 'theme') {
        const index = item === themes[0] ? art.indexOf(style) : artwork(item, 'theme');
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
        frame(layers[0], artwork(item, 'style'));
      }
    }
    shownStyle = choice.style;
    shownTheme = choice.theme;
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
        b.onclick = () => {
          choice[group] = opt.id;
          sync();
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
      choice = { ...defaults };
      sync();
      if (looks.classList.contains('font-view') || (phone.matches && activeTab === 'font')) revealFont();
    };
    $('#looks .dismiss').onclick = () => finishPicking(false);
    $('#done').onclick = () => finishPicking(true);
  }
  function saveSelection() {
    current = { ...choice };
    try {
      localStorage.setItem('ci:skin', current.theme);
      localStorage.setItem('ci:art', current.style);
      localStorage.setItem('ci:type', current.font);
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
    choice = { ...current };
    fontView(false, false);
    pickGroup('style');
    sync();
    root.dataset.picker = 'open';
    opener.setAttribute('aria-expanded', 'true');
    looks.showModal();
    $('.looks-scroll').scrollTop = 0;
    $('#looks-title').focus({ preventScroll: true });
  }
  function finishPicking(apply) {
    if (!looks.open) return;
    if (apply) saveSelection();
    else choice = { ...current };
    looks.close();
    delete root.dataset.picker;
    opener.setAttribute('aria-expanded', 'false');
    showFace(current.font);
    applyLook(current);
    opener.focus({ preventScroll: true });
  }
  function cycle(dir) {
    if (looks.open) return;
    const index = themes.findIndex((t) => t.id === current.theme);
    choice = { ...current, theme: themes[(index + dir + themes.length) % themes.length].id };
    saveSelection();
    applyLook(choice);
  }
  opener.onclick = openPicker;
  looks.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (looks.classList.contains('font-view')) fontView(false);
    else finishPicking(false);
  });
  looks.addEventListener('click', (e) => {
    if (e.target !== looks) return;
    const r = looks.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      finishPicking(false);
  });
  looks.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'r' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      $('#roll').click();
    }
  });
  showFace(current.font);
  return { cycle, cancelAppearance: () => finishPicking(false) };
}
