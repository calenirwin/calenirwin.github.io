import { cinema } from './cinema.js';
import { scenes } from './content.js';

const playlist = '7zoaQeUr7q1h5zGdD0bIDW';
const spotify = 'https://open.spotify.com/playlist/' + playlist;
const outside = 'target="_blank" rel="noopener noreferrer"';
const favourite = {
  key: 'once',
  title: 'The Once and Future King',
  author: 'T. H. White',
  label: 'Favourite',
  link: 'https://hardcover.app/books/the-once-and-future-king',
};
const lastRead = {
  key: 'devils',
  title: 'The Devils',
  author: 'Joe Abercrombie',
  label: 'Last read',
  link: 'https://hardcover.app/series/the-devils-joe-abercrombie',
};
const chair =
  '<div class="fireside"><div class="chair still nook" role="img" aria-label="Cale reads in headphones beside a turntable. Jasper is asleep at his feet."></div></div>';
const play =
  '<svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1Q2 0 3 .55L11 5.4Q12 6 11 6.6L3 11.45Q2 12 2 11" fill="currentColor"/></svg>';
const from = '<a class="from-player" href="#library">Library</a>';
let selectedBook = '';

export function library(sub, el) {
  if (sub === 'connect') {
    el.innerHTML = '<section class="account-link"><a class="link" href="https://cale-and-jasper.nelac.chatgpt.site/#library/connect">Owner sign-in</a></section>';
    return;
  }
  el.innerHTML = '<div class="room" aria-hidden="true"></div>';
  const paint = sub === 'cinema' ? cinema(el) : sub === 'listen' ? listen(el) : shelves(el);
  const feed = scenes.feed;
  const abort = new AbortController();
  let timer,
    busy = false,
    prev;
  async function poll() {
    clearTimeout(timer);
    if (document.hidden || abort.signal.aborted || busy) return;
    busy = true;
    try {
      const response = await fetch(feed, { credentials: 'omit', redirect: 'error', signal: abort.signal, cache: 'no-store' });
      if (!response.ok) throw Error('Offline');
      const { data } = await response.json();
      if (abort.signal.aborted) return;
      const changed = JSON.stringify(data);
      if (changed !== prev) paint(data);
      prev = changed;
    } catch {
      // A playback label is only accurate while the source is reachable.
      if (!abort.signal.aborted && prev) {
        const data = JSON.parse(prev);
        delete data.spotify;
        paint(data);
        prev = JSON.stringify(data);
      }
    } finally {
      busy = false;
      if (!document.hidden && !abort.signal.aborted) timer = setTimeout(poll, 30000);
    }
  }
  paint({});
  if (!feed) return;
  document.addEventListener('visibilitychange', poll);
  poll();
  return () => {
    abort.abort();
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', poll);
  };
}
function listen(el) {
  el.insertAdjacentHTML(
    'beforeend',
    `<section class="listening" aria-label="Seba Jun on Spotify">
    ${chair}
    <div class="phonograph">
      ${from}
      <h1>Seba Jun</h1>
      <iframe title="Seba Jun playlist on Spotify" src="https://open.spotify.com/embed/playlist/${playlist}?theme=0" width="100%" height="352" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
      <a class="service" href="${spotify}" ${outside}>Open in Spotify</a>
      <a class="live-music" hidden ${outside}><span>Playing now on Spotify</span><strong></strong></a>
    </div></section>`,
  );
  const current = el.querySelector('.live-music');
  return ({ spotify }) => {
    const t = spotify?.track;
    current.hidden = !t;
    current.href = t ? 'https://open.spotify.com/track/' + t.id : '#library/listen';
    current.querySelector('strong').textContent = t
      ? [t.title, t.artist].filter(Boolean).join(' · ')
      : '';
  };
}
function shelves(el) {
  el.insertAdjacentHTML(
    'beforeend',
    `<section class="collections" aria-label="Books, music and films">
    <div class="hearth">${chair}
      <div class="collection film">
        <a class="listen" href="#library/cinema" aria-label="Turn on the projector">
          <span class="jacket" aria-hidden="true"><img class="machine" src="/portfolio/art/machine.webp" alt=""></span>
          <span class="collection-action">${play}Cinema</span>
        </a>
        <div><h2>Film diary</h2><span class="credit"></span>
          <a class="service" href="#library/cinema">Letterboxd</a></div>
      </div>
    </div>
    <div class="collection reading">
      <button class="turn" type="button">
        <span class="jacket" aria-hidden="true"><span class="binding"></span></span>
        <span class="collection-action"><span class="tag"></span><svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" stroke="currentColor" fill="none" stroke-width="1.35"><path d="M2 4v10h9M5 1h9v10H5z"/></svg></span>
      </button>
      <div aria-live="polite" aria-atomic="true"><h2 class="book-name"></h2><span class="credit"></span></div>
      <a class="service" ${outside}>Hardcover</a>
    </div>
    <div class="collection music">
      <a class="listen" href="#library/listen" aria-label="Listen to Seba Jun">
        <span class="jacket" aria-hidden="true"><span class="pressing"></span></span>
        <span class="collection-action">${play}Listen</span>
      </a>
      <h2>Seba Jun</h2><span class="credit">Playlist</span>
      <a class="service" href="${spotify}" ${outside}>Spotify</a>
    </div>
  </section>`,
  );
  const $ = (s) => el.querySelector(s);
  const book = $('.reading'),
    turn = $('.turn'),
    binding = $('.binding');
  let books = [],
    index = 0,
    bookVersion;
  function showBook() {
    const b = books[index];
    book.dataset.cover = b.key || 'live';
    binding.replaceChildren();
    if (!b.key) {
      const text = document.createElement('i');
      text.textContent = b.title;
      binding.append(text);
      if (b.cover) {
        const image = new Image();
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        image.onload = () => {
          if (text.isConnected) binding.replaceChildren(image);
        };
        image.src = b.cover;
      }
    }
    $('.tag').textContent = b.label;
    $('.book-name').textContent = b.title;
    $('.reading .credit').textContent = b.author;
    $('.reading .service').href = b.link;
    $('.reading .service').ariaLabel = b.title + ' on Hardcover';
    turn.ariaLabel =
      b.label +
      ' · ' +
      b.title +
      (books.length > 1 ? '. Show ' + books[(index + 1) % books.length].title : '. Open on Hardcover');
    turn.classList.toggle('single', books.length === 1);
  }
  function flip(dir) {
    if (books.length === 1) {
      $('.reading .service').click();
      return;
    }
    index = (index + dir + books.length) % books.length;
    selectedBook = books[index].link;
    showBook();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      binding.animate(
        [
          { transform: 'rotateY(' + -67 * dir + 'deg)', opacity: 0.2 },
          { transform: 'rotateY(0)', opacity: 1 },
        ],
        { duration: 440, easing: 'cubic-bezier(.16,.8,.23,1)' },
      );
  }
  turn.onclick = () => flip(1);
  turn.onkeydown = (e) => {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      flip(e.key === 'ArrowLeft' ? -1 : 1);
    }
  };
  return ({ hardcover, letterboxd, spotify: live }) => {
    const version = JSON.stringify(hardcover?.books || []);
    if (bookVersion !== version) {
      bookVersion = version;
      books = hardcover?.books?.length ? [...hardcover.books] : [lastRead];
      if (!books.some((b) => b.link === favourite.link)) books.push(favourite);
      index = Math.max(
        0,
        books.findIndex((b) => b.link === selectedBook),
      );
      showBook();
    }
    const t = live?.track;
    $('.music h2').textContent = t?.title || 'Seba Jun';
    $('.music .credit').textContent = t
      ? ['Now playing', t.artist].filter(Boolean).join(' · ')
      : 'Playlist';
    $('.music .service').href = t ? 'https://open.spotify.com/track/' + t.id : spotify;
    $('.music .service').ariaLabel = (t?.title || 'Seba Jun') + ' on Spotify';
    const latest = letterboxd?.films?.[0];
    $('.film h2').textContent = latest?.title || 'Film diary';
    $('.film .credit').textContent = latest ? 'Last watched' : 'Night train';
    const link = $('.film .service');
    link.href = letterboxd?.profile || '#library/cinema';
    link.target = letterboxd?.profile ? '_blank' : '_self';
    link.rel = 'noopener noreferrer';
  };
}
