// An original, looping interlude, available between diary entries as well.
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
function nightTrain() {
  let state = 1985;
  const rand = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const trees = repeat(62, (i) => {
    const scale = 0.23 + rand() * 0.92;
    return (
      '<use href="#pine" transform="translate(' +
      i * 25 +
      ' ' +
      (552 + rand() * 56) +
      ') scale(' +
      scale +
      ')"/>'
    );
  });
  const stars = repeat(
    130,
    () =>
      '<circle cx="' +
      rand() * 960 +
      '" cy="' +
      rand() * 260 +
      '" r="' +
      (0.5 + rand() * 1.35) +
      '" opacity="' +
      (0.25 + rand() * 0.75) +
      '"/>',
  );
  const arch = '<path d="M0 415V371H130V415H121C120 358 10 358 9 415V550H0Z"/>';
  const cars = repeat(5, (i) => '<use href="#car" x="' + i * 140 + '"/>');
  return `<svg role="img" aria-label="A passenger train crosses a mountain viaduct under a rising moon." viewBox="0 0 960 540" class="night-train" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="twilight" x2="0" y2="1">
       <stop stop-color="#122240"/><stop offset=".32" stop-color="#485d81"/><stop offset=".59" stop-color="#fa9c64"/><stop offset=".7" stop-color="#f8ce88"/><stop offset="1" stop-color="#4a4d62"/>
      </linearGradient>
      <radialGradient id="glow"><stop stop-color="#ffedb5" stop-opacity=".7"/><stop offset="1" stop-color="#ffd7a3" stop-opacity="0"/></radialGradient>
      <path id="pine" d="M0 0v-176l-9 34 4-1-13 28 6-2-13 28 9-3-17 31 9-3-15 25 13-3-17 31 38-12V0h10v-23l36 12-15-31 12 3-17-27 10 5-16-32 8 4-13-30 6 5-11-30 4 2-9-34Z"/>
      <g id="car">
        <rect x="0" y="324" width="137" height="39" rx="5" fill="#1b1b34"/><path fill="#993d30" d="M1 330h135v23H1Z"/><path d="M0 354h136" stroke="#ffd494" stroke-width="3"/>
        <g fill="#ffd48c">${repeat(8, (i) => '<rect x="' + (i * 16 + 8) + '" y="334" width="10" height="13" rx="2"/>')}</g>
        <path d="M0 362h140" stroke="#0b1424" stroke-width="4"/>
        <circle cx="15" cy="363" r="6"/><circle cx="119" cy="363" r="6"/>
      </g>
    </defs>
    <rect width="960" height="540" fill="url(#twilight)"/>
    <g fill="#fff6c0">${stars}</g>
    <g class="luna"><circle cx="682" cy="181" r="205" fill="url(#glow)"/><circle cx="682" cy="181" r="86" fill="#ffe4aa"/></g>
    <g class="scuds" fill="#fad7b7" opacity=".48">
     <path d="M200 111l150-6 37-7 45 1 13 5 61 4-81 3Z M53 118l259-2-82 6Z M596 203l102-6 41-10 39 7 78 5-33 4Z M646 212l250-5-69 8Z"/>
    </g>
    <path fill="#78657a" d="M0 315 120 198 171 236 263 145 317 196 331 191 382 241 417 220 490 289 556 245 638 288 692 259 751 278 819 228 862 264 946 210 960 227V413H0Z"/>
    <path fill="#ffddbe" d="M120 198 171 236 154 237 119 218 101 223Z M218 189 263 145 317 196 267 172 272 188 251 176Z M331 191 380 239 337 214 322 220Z M390 243 417 220 449 252 412 236Z M798 245 819 228 838 244 820 239Z M912 240 946 210 960 227 941 223Z"/>
    <path fill="#414462" d="M0 197 57 223 156 269 195 257 330 310 367 281 410 295 478 317 545 339 600 304 627 314 792 243 815 255 934 182 960 164V404H0Z"/>
    <path fill="#28354c" d="M0 248 117 290 145 284 240 331 311 318 402 354 443 351 622 375 730 329 810 302 840 311 960 241V414H0Z"/>
    <g fill="#25273f" transform="translate(0 -10) scale(1 .68)">${trees}</g>
    <path fill="#425066" d="M0 399h960v141H0z"/>
    <g fill="#ffc88a" class="ripple">${repeat(42, (i) => '<rect x="' + (678 - (rand() - 0.28) * 165) + '" y="' + (397 + i * 3.3) + '" width="' + (4 + rand() * 90) + '" height="' + (1 + rand() * 2) + '" rx="1.2" opacity="' + rand() * 0.7 + '"/>')}</g>
    <g class="express">${cars}
      <path fill="#911e19" d="M695 363v-39h86q36 0 52 39Z"/>
      <path fill="#fddf87" d="M711 330h30v16h-30ZM765 330h18l20 16h-38Z"/>
      <path d="M695 355h132" stroke="#f8dc9a" stroke-width="3"/>
      <path d="M695 363h139" stroke="#171a2d" stroke-width="8"/><circle cx="825" cy="351" r="5" fill="#fffbc5"/><path fill="#ffffdc" opacity=".32" d="M825 351l158-40v66Z"/>
    </g>
    <path d="M0 369h960" stroke="#17172a" stroke-width="5"/>
    <g fill="#13182a">${repeat(8, (i) => '<g transform="translate(' + (i * 130 - 35) + ' 0)">' + arch + '</g>')}</g>
    <g fill="#101a2c" class="pines">${trees}</g>
    <g fill="#0a1224"><use href="#pine" transform="translate(15 551) scale(2.8)"/><use href="#pine" transform="translate(67 570) scale(1.8)"/><use href="#pine" transform="translate(910 570) scale(1.3)"/><use href="#pine" transform="translate(966 570) scale(2.3)"/></g>
  </svg>`;
}

export function cinema(el) {
  el.querySelector('.room')?.remove();
  el.insertAdjacentHTML(
    'beforeend',
    `<section class="theatre" aria-label="Cinema">
    <div class="auditorium">
      <div class="beam" aria-hidden="true">${repeat(44, (i) => '<i style="left:' + ((i * 61) % 98) + '%;top:' + ((i * 47) % 100) + '%;animation-delay:-' + i * 0.68 + 's"></i>')}</div>
      <div class="silver">
        <div class="screen">
          ${nightTrain()}
          <a class="diary-title" hidden target="_blank" rel="noopener noreferrer">
            <img alt="" hidden referrerpolicy="no-referrer">
            <span><small></small><strong></strong><time></time></span>
          </a>
          <div class="leader" aria-hidden="true"><i>3</i><i>2</i><i>1</i></div>
        </div>
        <div class="reel-controls">
          <button type="button" class="start-again">Replay</button>
          <button type="button" class="toggle-reel">Pause</button>
          <button type="button" class="newer" hidden>Newer</button>
          <button type="button" class="older" hidden>Older</button>
          <a href="https://letterboxd.com/" target="_blank" rel="noopener noreferrer">Letterboxd</a>
        </div>
      </div>
      <div class="sofa" role="img" aria-label="Cale with a bucket of popcorn and Jasper asleep on his lap under a brass projector."></div>
      <a href="#library" class="from-player">Library</a>
    </div>
  </section>`,
  );
  const $ = (s) => el.querySelector(s),
    stage = $('.theatre'),
    screen = $('.screen'),
    link = $('.diary-title');
  const pause = $('.toggle-reel'),
    replay = $('.start-again'),
    train = $('.night-train');
  const newer = $('.newer'),
    older = $('.older'),
    title = $('.diary-title strong'),
    cover = $('.diary-title img');
  let reels = [],
    index = 0,
    last,
    position;
  function resetLeader() {
    stage.classList.remove('paused');
    pause.textContent = 'Pause';
    for (const a of screen.getAnimations({ subtree: true })) {
      a.currentTime = 0;
      a.play();
    }
  }
  const stamp = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'UTC' });
  function show() {
    const film = reels[index];
    link.hidden = !film;
    train.style.visibility = film ? 'hidden' : 'visible';
    screen.classList.toggle('with-film', !!film);
    train.setAttribute('aria-hidden', String(!!film));
    pause.hidden = !!film;
    newer.hidden = older.hidden = !reels.length;
    replay.textContent = film ? 'Interlude' : 'Replay';
    older.hidden = !film;
    newer.hidden = index === 0;
    newer.textContent = film ? 'Newer' : 'Diary';
    if (!film) return;
    link.href = film.link;
    title.textContent = film.title;
    title.style.setProperty(
      '--letters',
      film.title.length > 52 ? '6cqw' : film.title.length > 23 ? '7.7cqw' : '10cqw',
    );
    $('.diary-title small').textContent = film.year;
    const time = $('.diary-title time');
    time.dateTime = film.date;
    time.textContent = 'Watched ' + stamp.format(new Date(film.date + 'T00:00Z'));
    cover.hidden = true;
    cover.removeAttribute('src');
    if (film.cover) {
      cover.onload = () => (cover.hidden = false);
      cover.onerror = () => (cover.hidden = true);
      cover.src = film.cover;
    }
    older.hidden = index === reels.length - 1;
  }
  function cut(next) {
    index = next;
    position = reels[index]?.link || 'short';
    show();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      screen.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 300 });
  }
  pause.onclick = () => {
    pause.textContent = stage.classList.toggle('paused') ? 'Play' : 'Pause';
  };
  replay.onclick = () => {
    cut(reels.length);
    resetLeader();
  };
  newer.onclick = () => cut(index === reels.length ? 0 : index - 1);
  older.onclick = () => cut((index + 1) % reels.length);
  return ({ letterboxd }) => {
    const signature = JSON.stringify(letterboxd || {});
    if (last === signature) return;
    last = signature;
    reels = letterboxd?.films || [];
    index =
      position === 'short'
        ? reels.length
        : Math.max(
            0,
            reels.findIndex((f) => f.link === position),
          );
    $('.reel-controls a').href = letterboxd?.profile || 'https://letterboxd.com/';
    show();
  };
}
