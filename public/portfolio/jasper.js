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
    [0, 'watch'], [680, 'stand'], [850, 'bow'], [1330, 'gather'],
    [1480, 'reach'], [1620, 'leap'], [1820, 'catch'], [2000, 'land'], [2110, 'plant'],
    [2210, 'bow'], [2860, 'down'], [3570, 'watch'], [3730, 'watch'],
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

const actions = { sniff, chase, pounce, sleep: settle };

function play(bio) {
  const scenes = [...bio.querySelectorAll('.jasper-scene')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const control = new AbortController();
  const options = { signal: control.signal };
  const runs = new Map();
  let prepared;

  function reset(scene) {
    runs.delete(scene);
    stop(scene.querySelector('.jasper-poster'));
    delete scene.dataset.playing;
    scene.querySelector('button').disabled = reduced.matches;
  }

  async function begin(scene) {
    if (reduced.matches || runs.has(scene) || !scene.isConnected) return;
    const action = scene.dataset.action;
    const stage = scene.querySelector('.jasper-poster');
    const run = Symbol();
    runs.set(scene, run);
    scene.dataset.playing = '';
    // Only the chase and leap need the second sheet. Decode it before takeoff.
    if (action === 'chase' || action === 'pounce') {
      if (!prepared) {
        const image = new Image();
        image.src = stride;
        prepared = image.decode().then(() => true, () => false);
      }
      const ready = await prepared;
      if (runs.get(scene) !== run) return;
      if (!ready) {
        prepared = undefined;
        reset(scene);
        return;
      }
    }
    stage.querySelectorAll('.thistledown i').forEach((seed, n) => {
      const direction = n % 2 ? 1 : -1;
      seed.animate([
        { transform: 'translate(0,0)' },
        { transform: 'translate(' + direction * 85 + '%, -68%) rotate(' + direction * 32 + 'deg)' },
        { transform: 'translate(0,0)' },
      ], { duration: 3500 + n * 190, easing: 'ease-in-out' });
    });
    actions[action](stage);
    await Promise.allSettled(stage.getAnimations({ subtree: true }).map(a => a.finished));
    if (runs.get(scene) === run) reset(scene);
  }

  // Each illustration plays once when it reaches the reader. The same drawings
  // stay visible when animation is disabled, unavailable or interrupted.
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.intersectionRatio < .65) continue;
      observer.unobserve(entry.target);
      begin(entry.target);
    }
  }, { threshold: .65 });

  for (const scene of scenes) {
    const button = scene.querySelector('.jasper-play');
    button.hidden = false;
    button.addEventListener('click', () => {
      observer.unobserve(scene);
      begin(scene);
    }, options);
    reset(scene);
  }
  reduced.addEventListener('change', () => scenes.forEach(reset), options);
  const arrival = document.getElementById('arrival');
  const waiting = new MutationObserver(start);
  function start() {
    if (control.signal.aborted) return;
    if (arrival && !arrival.hidden) {
      waiting.observe(arrival, { attributes: true, attributeFilter: ['hidden'] });
      return;
    }
    waiting.disconnect();
    scenes.forEach(scene => observer.observe(scene));
  }
  const poster = new Image();
  poster.src = '/portfolio/art/' + (matchMedia('(max-width: 760px)').matches ? 'light/' : '') + 'jasper-poses.webp';
  poster.decode().then(start, start);

  return () => {
    control.abort();
    waiting.disconnect();
    observer.disconnect();
    scenes.forEach(reset);
  };
}
