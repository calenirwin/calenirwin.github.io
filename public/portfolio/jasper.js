import { ageAdjective } from './age.js';

export function about(el) {
  const template = document.getElementById('about-page');
  if (template) el.replaceChildren(template.content.cloneNode(true));
  const birth = el.querySelector('[data-birth]');
  if (birth) birth.textContent = ageAdjective(birth.dataset.birth) || '';
  return play(el.querySelector('#bio'));
}

// Both nine-cell sheets are aligned to the paws. Hold each drawing intact
// while the body follows a continuous path between takeoff and landing.
const poses = ['sit', 'watch', 'sneeze', 'stand', 'sniff', 'bow', 'down', 'chin', 'sleep',
  'gather', 'push', 'stretch', 'land', 'plant', 'tuck', 'reach', 'leap', 'catch'];
const stride = '/portfolio/art/jasper-stride.webp';

function perform(stage, drawings, path = []) {
  const dog = stage.querySelector('.jasper-dog');
  const stills = getComputedStyle(dog).backgroundImage;
  const duration = drawings.at(-1)[0];
  dog.animate(drawings.map(([time, name]) => {
    const n = poses.indexOf(name);
    return {
      offset: time / duration,
      easing: 'step-end',
      backgroundImage: n < 9 ? stills : 'url(' + stride + ')',
      backgroundPosition: (n % 3 * 50) + '% ' + (Math.floor(n % 9 / 3) * 50) + '%',
    };
  }), duration);
  if (!path.length) return;
  dog.animate(path.map(([time, x, y, size = 1]) => ({
    offset: time / duration,
    transform: 'translate(' + x + '%, ' + y + '%) scale(' + size + ')',
  })), duration);
  const shadow = stage.querySelector('.jasper-shadow');
  const ratio = dog.offsetWidth / shadow.offsetWidth;
  shadow.animate(path.map(([time, x, y, size = 1]) => ({
    offset: time / duration, opacity: Math.max(.25, 1 + y / 28),
    transform: 'translateX(' + x * ratio + '%) scaleX(' + size + ')',
  })), duration);
}

// A seed is 28 × 35 in the 560-unit stage. Percentage translations keep
// the same flight path when rotating a phone or resizing the window.
function drift(stage, delay, duration, path, size = 1) {
  const seed = document.createElement('i');
  seed.className = 'jasper-seed';
  stage.append(seed);
  seed.animate(path.map(([x, y, angle, opacity = 1]) => ({
    transform: 'translate(' + ((x / 28 - .5) * 100) + '%, ' + ((y / 35 - .5) * 100) +
      '%) rotate(' + angle + 'deg) scale(' + size + ')',
    opacity,
  })), { delay, duration, fill: 'backwards' }).onfinish = () => seed.remove();
}

function scatter(stage, delay) {
  stage.querySelector('.tall-puff').animate(
    { transform: ['rotate(0)', 'rotate(14deg)', 'rotate(-4deg)', 'rotate(2deg)', 'rotate(0)'] },
    { delay, duration: 820, easing: 'ease-out' });
  // A short gust lifts the seeds together. They separate as the wind dies.
  for (let n = 0; n < 13; n++) {
    const x = 104 + n * 33;
    const high = 24 + (n * 67 % 117);
    const swing = 30 * Math.sin(n * 1.6);
    drift(stage, delay + n * 18, 1690 + (n * 103 % 870), [
      [458, 244, 70, 0], [471 + swing, 174 + swing, 58 + swing],
      [x * .35 + 302, high + 28, -16 + swing],
      [x * .74 + 110, high, swing, .85],
      [x, high - 19, -42 + swing, 0],
    ], .4 + (n * 13 % 61) / 100);
  }
}

function sniff(stage) {
  perform(stage, [
    [0, 'sit'], [570, 'watch'], [1030, 'stand'], [1270, 'sniff'], [2000, 'stand'],
    [2210, 'watch'], [2450, 'sneeze'], [2680, 'watch'], [3880, 'sit'], [4100, 'sit'],
  ], [
    [0, 0, 0], [1230, 0, 0], [1520, 1.5, 0], [1690, .5, 0], [1900, 1.6, 0],
    [2190, 0, 0], [2430, -1, 0], [2520, 1.5, 0], [2690, 0, 0], [4100, 0, 0],
  ]);
  stage.querySelector('.low-puff').animate(
    { transform: ['rotate(0)', 'rotate(12deg)', 'rotate(4deg)', 'rotate(12deg)', 'rotate(-5deg)', 'rotate(0)'] },
    { delay: 1290, duration: 990 });
  drift(stage, 1440, 1010, [[400, 346, 25, 0], [399, 300, -22], [366, 218, -42], [321, 133, -10, 0]], .68);
  scatter(stage, 2470);
}

function pounce(stage) {
  // A play bow, a weight shift onto the hind legs, then one airborne arc.
  perform(stage, [
    [0, 'sit'], [230, 'watch'], [680, 'stand'], [850, 'bow'], [1330, 'gather'],
    [1480, 'reach'], [1620, 'leap'], [1820, 'catch'], [2000, 'land'], [2110, 'plant'],
    [2210, 'bow'], [2860, 'down'], [3570, 'sit'], [3730, 'sit'],
  ], [
    [0, 0, 0], [660, 0, 0], [870, -4, 0, .96], [1320, -6, 0, .96],
    [1480, -7, 0, .9], [1620, -1, -6, .89], [1760, 6, -12, .88],
    [1860, 11, -12, .88], [1950, 15, -8, .88], [2100, 20, 0, .88],
    [2210, 20, 0, .89], [2770, 20, 0, .89], [2980, 13, 0, .95],
    [3480, 13, 0, .95], [3610, 0, 0], [3730, 0, 0],
  ]);
  drift(stage, 0, 2700, [
    [453, 233, 66, 0], [445, 177, -44], [378, 143, -73], [332, 87, -23],
    [344, 49, 31], [398, 63, 58], [481, 49, 8], [504, 20, -24, 0],
  ], 1.08);
  scatter(stage, 2080);
}

function chase(stage) {
  const run = ['gather', 'push', 'stretch', 'land', 'plant', 'tuck'];
  const frames = Array.from({ length: 12 }, (_, i) => [i * 67, run[i % 6]]);
  perform(stage, [
    ...frames, [804, 'gather'], [880, 'reach'], [995, 'leap'], [1140, 'catch'],
    [1300, 'land'], [1380, 'plant'], [1470, 'bow'], [2050, 'bow'],
  ], [
    [0, -178, 0], [134, -155, -7], [268, -132, 0], [335, -120, -6],
    [402, -109, 0], [536, -86, -7], [670, -63, 0], [737, -52, -6],
    [804, -41, 0], [880, -33, 0], [995, -21, -11], [1100, -10, -18],
    [1200, -2, -17], [1300, 5, -9], [1380, 8, 0], [1510, 7, 0], [2050, 0, 0],
  ]);
  drift(stage, 0, 2600, [[42, 104, 35, 0], [173, 85, 52], [272, 52, 18],
    [342, 37, -26], [385, 60, 28], [422, 85, 63], [481, 58, 33], [529, 22, -12, 0]]);
}

function settle(stage) {
  perform(stage, [[0, 'sit'], [420, 'down'], [1140, 'chin'], [1740, 'sleep'], [1950, 'sleep']]);
  drift(stage, 160, 3250, [[458, 225, 35, 0], [410, 142, -24], [329, 163, -44],
    [349, 242, 34], [339, 305, -12], [340, 307, 10], [341, 306, 2, 0]], .68);
}

function stop(stage) {
  for (const animation of stage.getAnimations({ subtree: true })) animation.cancel();
  stage.querySelectorAll('.jasper-seed').forEach(seed => seed.remove());
}

function play(bio) {
  const meadow = bio.querySelector('.meadow');
  const button = bio.querySelector('.pet-jasper');
  const opening = bio.querySelector('.bio-opening');
  const marker = bio.querySelector('.bio-copy hr');
  const closing = bio.querySelector('.jasper-spotlight');
  const rest = bio.querySelector('.jasper-rest');
  const interlude = document.createElement('div');
  interlude.className = 'jasper-chase';
  interlude.setAttribute('aria-hidden', 'true');
  interlude.append(meadow.querySelector('.jasper-shadow').cloneNode(), meadow.querySelector('.jasper-dog').cloneNode());
  marker?.after(interlude);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const inline = matchMedia('(max-width: 900px), (max-height: 510px)');
  const runningDog = new Image();
  let loaded, current, disposed = false, revision = 0;
  // Loading the extra running poses never delays the letter or the first scene.
  function prepareRun() {
    if (!loaded) {
      runningDog.src = stride;
      loaded = runningDog.decode().then(() => true, () => false);
    }
    return loaded;
  }
  async function show(part, repeat = false) {
    if (disposed || (part === current && !repeat)) return;
    const turn = ++revision;
    current = part;
    const stage = inline.matches ? [meadow, interlude, rest][part] : meadow;
    stop(stage);
    if (stage === meadow) meadow.dataset.scene = ['sniff', 'play', 'sleep'][part];
    if (reduced.matches) return;
    if (stage === meadow) {
      stage.querySelectorAll('.thistledown i').forEach((seed, n) => {
        const direction = n % 2 ? 1 : -1;
        seed.animate([
          { transform: 'translate(0,0)' },
          { transform: 'translate(' + direction * 85 + '%, -68%) rotate(' + direction * 32 + 'deg)' },
          { transform: 'translate(0,0)' },
        ], { duration: 3900 + n * 190, easing: 'ease-in-out' });
      });
    }
    if (part === 0) {
      sniff(stage);
    } else if (part === 1) {
      if (!await prepareRun() || disposed || turn !== revision) return;
      if (stage === meadow) pounce(stage);
      else chase(stage);
    } else if (stage === meadow) {
      settle(stage);
    } else {
      perform(rest, [[0, 'chin'], [860, 'sleep'], [1050, 'sleep']]);
    }
  }
  // Wait until the running strip is in view on phones. On tall monitors
  // the second passage can already be visible alongside the greeting.
  const reached = node => {
    const box = node.getBoundingClientRect();
    return box.top + box.height * .75 <= innerHeight;
  };
  function position() {
    if (opening.getBoundingClientRect().top >= 0) return 0;
    if (reached(closing)) return 2;
    return marker && reached(inline.matches ? interlude : marker) ? 1 : 0;
  }
  function update() { show(position()); }
  function reset() {
    [meadow, interlude, rest].forEach(stop);
    current = undefined;
    delete meadow.dataset.scene;
    update();
  }
  function pet() {
    if (reduced.matches) return;
    if (!inline.matches && position() === 2) show(2, true);
    else if (inline.matches) show(0, true);
    else show(current === 0 ? 1 : 0, true);
  }
  // No scroll loop. Play once as each passage arrives and leave the final
  // pose in place until the next passage, or a tap on Jasper.
  const observer = new IntersectionObserver(update, { threshold: [.75, 1] });
  // On slow connections the opening signature can outlast the first
  // gesture. Wait for the actual drawing and signature to be ready.
  const arrival = document.getElementById('arrival');
  const waiting = new MutationObserver(start);
  function start() {
    if (disposed) return;
    if (arrival && !arrival.hidden) {
      waiting.observe(arrival, { attributes: true, attributeFilter: ['hidden'] });
      return;
    }
    waiting.disconnect();
    for (const part of [opening, marker, interlude, closing]) {
      if (part?.isConnected) observer.observe(part);
    }
  }
  const poster = new Image();
  poster.src = window.portfolioArt.url('jasper-poses');
  poster.decode().then(start, start);
  reduced.addEventListener('change', reset);
  inline.addEventListener('change', reset);
  button.addEventListener('click', pet);
  return () => {
    disposed = true;
    waiting.disconnect();
    observer.disconnect();
    reduced.removeEventListener('change', reset);
    inline.removeEventListener('change', reset);
    button.removeEventListener('click', pet);
    [meadow, interlude, rest].forEach(stop);
  };
}
