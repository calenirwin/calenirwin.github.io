import {
  geoOrthographic,
  geoPath,
  geoGraticule10,
  geoDistance,
  geoInterpolate,
  feature,
  mesh,
} from './vendor/geo.js';
import { scenes, safeFields } from './content.js';
const locations = [["spokane",[-117.39178,47.68526]],["trent",[-78.28956,44.35776]],["ministry",[-78.3333,44.3011]],["queens",[-76.495,44.225]],["toronto",[-79.3833,43.65]]];
const stops = locations.map(([key,pos]) => ({
  ...safeFields(scenes.stops.find(stop => stop.key === key) || {}),
  key, pos,
}));
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function art(i) {
  return '<div role="img" aria-label="' + stops[i].alt + '" class="place place' + i + '"></div>';
}
function detail(i) {
  const d = stops[i];
  return (
    '<article class="stop">' +
    art(i) +
    '<div class="stopcopy"><h1>' +
    d.city +
    '</h1><h2>' +
    d.site +
    '</h2><p>' +
    d.desc +
    '</p></div></article>'
  );
}
const json = (f) => fetch(new URL('./vendor/' + f + '.json', import.meta.url)).then((r) => r.json());
const land = (w) => ({
  ground: feature(w, w.objects.land),
  borders: mesh(w, w.objects.countries, (a, b) => a !== b),
});
let coast, lakes, detailCoast, geography;
export function atlas(sub, elem) {
  let index = Math.max(
      0,
      stops.findIndex((p) => p.key === sub),
    ),
    flat = false,
    alive = true;
  const abort = new AbortController(),
    bind = (e, n, fn, o = {}) => e.addEventListener(n, fn, { ...o, signal: abort.signal });
  const $ = (s) => elem.querySelector(s);
  elem.innerHTML =
    '<div class="atlas-page"><div class="atlas-tabs tabs"><button data-v="globe" aria-pressed="true">Globe</button><button data-v="flat" aria-pressed="false">Timeline</button><a href="/about/">Bio</a></div>' +
    '<div class="globe-view"><div class="map"><canvas tabindex="0" role="application" aria-label="Globe. Drag to turn. Pinch, scroll or use plus and minus to zoom. Left and right keys change chapters."></canvas><div class="pins"></div>' +
    '<div class="zoom"><button data-zoom="in" aria-label="Zoom in">+</button><button data-zoom="out" aria-label="Zoom out">−</button><button data-zoom="all" aria-label="Show full route" title="Show full route"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.7"/><path d="M12 0v5M12 19v5M0 12h5M19 12h5"/></svg></button></div></div>' +
    '<div class="current" aria-live="polite">' +
    detail(index) +
    '</div></div>' +
    '<div class="strip" hidden tabindex="0" aria-label="Timeline from Spokane to Toronto">' +
    stops.map((s, i) => detail(i)).join('') +
    '</div>' +
    '<nav class="stops" aria-label="Chapters">' +
    stops
      .map(
        (d, i) =>
          '<button aria-label="' +
          d.site +
          ', ' +
          d.city +
          '" data-ch="' +
          i +
          '"><i></i><span>' +
          d.label +
          '</span></button>',
      )
      .join('') +
    '</nav></div>';
  const canvas = $('canvas'),
    ctx = canvas.getContext('2d'),
    sheet = $('.strip'),
    map = $('.map'),
    buttons = [...elem.querySelectorAll('[data-ch]')];
  const dots = stops.map((d, i) => {
    const dot = document.createElement('button');
    dot.className = 'pin';
    dot.setAttribute('aria-label', d.label + ', ' + d.loc);
    dot.onclick = () => choose(i);
    $('.pins').append(dot);
    return dot;
  });
  const overview = [-98, 45, 0.96];
  let centre = overview.slice(),
    w = 0,
    h = 0,
    r = 0,
    z = 1,
    frame = 0,
    move = 0,
    scrollStop,
    presses = new Map(),
    globe = geoOrthographic().precision(0.55),
    grid = geoGraticule10(),
    path = geoPath(globe, ctx);
  const project = (i) => {
    const p = stops[i].pos;
    return geoDistance(centre, p) < Math.PI / 2 ? globe(p) : null;
  };
  let colour, accent;
  function palette() {
    const s = getComputedStyle(document.documentElement);
    colour = s.getPropertyValue('--tint').trim();
    accent = s.getPropertyValue('--deep').trim();
    schedule();
  }
  palette();
  function size() {
    if (flat) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    const d = Math.min(2, devicePixelRatio);
    canvas.width = w * d;
    canvas.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    r = Math.min(w, h) * 0.466;
    schedule();
  }
  function schedule() {
    if (!frame && alive && !flat) frame = requestAnimationFrame(draw);
  }
  function draw() {
    frame = 0;
    if (!alive || flat || !w || !h) return;
    z = centre[2];
    const R = r * z,
      aperture = Math.min(r, R),
      x = w / 2,
      y = h / 2;
    globe
      .rotate([-centre[0], -centre[1]])
      .translate([x, y])
      .scale(R)
      .clipExtent([
        [0, 0],
        [w, h],
      ]);
    ctx.clearRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(
      x,
      y,
      0.66 * aperture,
      x,
      y,
      aperture + Math.min(55, 0.18 * aperture),
    );
    glow.addColorStop(0, 'transparent');
    glow.addColorStop(0.68, colour + '30');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, aperture, 0, Math.PI * 2);
    ctx.clip();
    const water = ctx.createRadialGradient(x - R * 0.33, y - R * 0.44, 0, x, y, R);
    water.addColorStop(0, '#305b7d');
    water.addColorStop(0.75, '#102e4b');
    water.addColorStop(1, '#0b243d');
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, w, h);
    function shape(item, fill, stroke, lw) {
      ctx.beginPath();
      path(item);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.lineWidth = lw;
        ctx.strokeStyle = stroke;
        ctx.stroke();
      }
    }
    const layer = (z > 3.2 && !move && !presses.size && detailCoast) || coast;
    if (layer) {
      let grass = ctx.createLinearGradient(x - 0.6 * R, y - R, x + 0.6 * R, y + R);
      grass.addColorStop(0, colour);
      grass.addColorStop(0.5, '#577e89');
      grass.addColorStop(1, '#153543');
      ctx.save();
      ctx.shadowColor = '#051f33';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 3;
      shape(layer.ground, grass, '#bed9d6aa', 0.8);
      ctx.restore();
      shape(layer.borders, null, '#b0cdd377', 0.7);
      if (geography && z > 1.8) {
        shape(geography.states, null, '#cce8e968', 0.7);
        shape(geography.rivers, null, '#193955a8', z > 7 ? 1.3 : 0.85);
        shape(geography.lakes, water, '#d7efeeee', 0.6);
      } else if (lakes) shape(lakes, water, '#cce2dc90', 0.65);
    }
    shape(grid, null, '#cbe6ff40', 0.65);
    const shade = ctx.createRadialGradient(
      x - aperture * 0.28,
      y - aperture * 0.32,
      0.29 * aperture,
      x,
      y,
      aperture,
    );
    shade.addColorStop(0, 'transparent');
    shade.addColorStop(0.7, '#010b1e27');
    shade.addColorStop(0.96, '#00091d99');
    shade.addColorStop(1, colour + '72');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = colour + 'b9';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(x, y, aperture, 0, Math.PI * 2);
    ctx.stroke();
    // Draw each geodesic with altitude in proportion to its angular length.
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1].pos,
        b = stops[i].pos,
        arc = geoInterpolate(a, b),
        len = geoDistance(a, b);
      let penned = false;
      ctx.beginPath();
      for (let j = 0; j <= 80; j++) {
        const t = j / 80,
          pt = arc(t),
          dist = geoDistance(centre, pt);
        if (dist > Math.PI / 2) {
          penned = false;
          continue;
        }
        const px = globe(pt),
          lift = R * Math.sin(Math.PI * t) * len * 0.139;
        if (!penned) ctx.moveTo(...px);
        else ctx.lineTo(px[0], px[1] - lift);
        penned = true;
      }
      ctx.strokeStyle = accent;
      ctx.globalAlpha = i > index ? 0.65 : 1;
      ctx.lineWidth = i > index ? 1.45 : 2.1;
      ctx.setLineDash(i > index ? [4, 5] : []);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    let occupied = [];
    // Nearby campuses are grouped until zoom brings them apart. The chapter rail is always available.
    for (const i of [index, ...[0, 1, 2, 3, 4].filter((i) => i !== index)]) {
      const p = project(i),
        dot = dots[i];
      dot.hidden =
        !p ||
        Math.hypot(p[0] - x, p[1] - y) > aperture - 8 ||
        p[0] < 12 ||
        p[0] > w - 12 ||
        p[1] < 12 ||
        p[1] > h - 12 ||
        occupied.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 42);
      if (!dot.hidden) {
        occupied.push(p);
        dot.style.left = p[0] + 'px';
        dot.style.top = p[1] + 'px';
        dot.classList.toggle('on', i === index);
        if (i === index || (z >= 8 && Math.hypot(p[0] - x, p[1] - y) < aperture - 56)) {
          const m = stops[i].city;
          ctx.font = '550 14px Mona, sans-serif';
          ctx.fillStyle = '#fff';
          ctx.textAlign = 'center';
          const pad = ctx.measureText(m).width * 0.5 + 5;
          ctx.shadowColor = '#001023';
          ctx.shadowBlur = 5;
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#0a213889';
          const dx = i === 3 ? 13 : i === 1 || i === 2 ? -10 : 0;
          const bx = clamp(p[0] + dx, pad, w - pad),
            by = i === 4 || p[1] < 58 ? p[1] + 33 : p[1] - 23;
          ctx.strokeText(m, bx, by);
          ctx.fillText(m, bx, by);
          ctx.shadowBlur = 0;
        }
      }
    }
    ctx.restore();
  }
  function halt() {
    cancelAnimationFrame(move);
    move = 0;
  }
  function fly(target, ms = 980) {
    halt();
    const a = centre.slice(),
      start = performance.now();
    const lon = ((((target[0] - a[0]) % 360) + 540) % 360) - 180;
    function step(t) {
      const k = reduced() ? 1 : clamp((t - start) / ms, 0, 1),
        s = k * k * (3 - 2 * k);
      centre = [
        a[0] + lon * s,
        a[1] + (target[1] - a[1]) * s,
        Math.exp(Math.log(a[2]) * (1 - s) + Math.log(target[2]) * s),
      ];
      move = k < 1 ? requestAnimationFrame(step) : 0;
      schedule();
    }
    move = requestAnimationFrame(step);
  }
  function locate(i) {
    const [lng, lat] = stops[i].pos;
    fly([lng, lat, i === 0 ? 1.65 : i === 1 ? 4.25 : i === 2 ? 9 : Math.min(19, 4240 / r)]);
  }
  function select(i) {
    index = i;
    buttons.forEach((e, j) => e.setAttribute('aria-current', i === j ? 'step' : 'false'));
    $('.current').innerHTML = detail(i);
    [...sheet.children].forEach((node, j) => {
      node.classList.toggle('centred', i === j);
      node.setAttribute('aria-hidden', i !== j);
    });
  }
  function slide(i, instant = false) {
    const t = sheet.children[i];
    sheet.scrollTo({
      left: t.offsetLeft + t.clientWidth / 2 - sheet.clientWidth / 2,
      behavior: instant || reduced() ? 'instant' : 'smooth',
    });
  }
  function choose(i) {
    select(i);
    if (flat) slide(i);
    else locate(i);
  }
  function mode(useStrip) {
    flat = useStrip;
    $('.globe-view').hidden = flat;
    sheet.hidden = !flat;
    $('.atlas-page').classList.toggle('flat', flat);
    $('[data-v=flat]').setAttribute('aria-pressed', flat);
    $('[data-v=globe]').setAttribute('aria-pressed', !flat);
    if (flat) {
      halt();
      slide(index, true);
    } else {
      size();
      locate(index);
    }
  }
  function magnify(scale, instant) {
    halt();
    let dest = [centre[0], centre[1], clamp(scale, 0.68, 22)];
    if (instant) {
      centre = dest;
      schedule();
    } else fly(dest, 370);
  }
  buttons.forEach((b, i) => (b.onclick = () => choose(i)));
  [...sheet.children].forEach((node, i) => {
    node.onclick = () => {
      if (i !== index) choose(i);
    };
  });
  $('[data-v=flat]').onclick = () => mode(true);
  $('[data-v=globe]').onclick = () => mode(false);
  $('[data-zoom=all]').onclick = () => fly(overview);
  $('[data-zoom=in]').onclick = () => magnify(centre[2] * 1.7);
  $('[data-zoom=out]').onclick = () => magnify(centre[2] / 1.7);
  bind(
    sheet,
    'scroll',
    () => {
      clearTimeout(scrollStop);
      scrollStop = setTimeout(() => {
        if (!flat) return;
        const dist = [...sheet.children].map((t) =>
          Math.abs(t.offsetLeft + t.clientWidth / 2 - sheet.scrollLeft - sheet.clientWidth / 2),
        );
        select(dist.indexOf(Math.min(...dist)));
      }, 100);
    },
    { passive: true },
  );
  bind(
    sheet,
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.ctrlKey) {
        e.preventDefault();
        sheet.scrollLeft += e.deltaY;
      }
    },
    { passive: false },
  );
  bind(
    canvas,
    'wheel',
    (e) => {
      e.preventDefault();
      magnify(centre[2] * Math.exp(-clamp(e.deltaY, -140, 140) * 0.00195), true);
    },
    { passive: false },
  );
  const pinch = () => {
    const a = [...presses.values()];
    return a.length < 2 ? 0 : Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
  };
  bind(canvas, 'pointerdown', (e) => {
    halt();
    canvas.setPointerCapture(e.pointerId);
    presses.set(e.pointerId, [e.clientX, e.clientY]);
    map.classList.add('drag');
  });
  bind(canvas, 'pointermove', (e) => {
    const old = presses.get(e.pointerId);
    if (!old) return;
    const d = pinch();
    presses.set(e.pointerId, [e.clientX, e.clientY]);
    if (d) {
      magnify((centre[2] * pinch()) / d, true);
      return;
    }
    const speed = 60 / (r * centre[2]);
    centre[0] -= ((e.clientX - old[0]) * speed) / Math.max(0.38, Math.cos((centre[1] * Math.PI) / 180));
    centre[1] = clamp(centre[1] + (e.clientY - old[1]) * speed, -85, 85);
    schedule();
  });
  for (const type of ['lostpointercapture', 'pointerup', 'pointercancel'])
    bind(canvas, type, (e) => {
      presses.delete(e.pointerId);
      if (!presses.size) {
        map.classList.remove('drag');
        schedule();
      }
    });
  bind(document, 'keydown', (e) => {
    if (document.querySelector('dialog[open]') || e.metaKey || e.altKey || e.ctrlKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      choose(clamp(index + (e.key === 'ArrowRight' ? 1 : -1), 0, 4));
    }
    if (!flat && ['+', '=', '-'].includes(e.key)) {
      e.preventDefault();
      magnify(centre[2] * (e.key === '-' ? 0.7 : 1.5));
    }
  });
  bind(window, 'skin', palette);
  const ro = new ResizeObserver(size);
  ro.observe(canvas);
  select(index);
  size();
  if (sub === 'timeline') mode(true);
  else if (index) locate(index);
  if (!coast)
    Promise.all([json('world'), json('lakes')])
      .then(([w, l]) => {
        coast = land(w);
        lakes = l;
        schedule();
      })
      .catch(() => {
        if (alive) mode(true);
      });
  if (!geography)
    json('water')
      .then((w) => {
        geography = w;
        schedule();
      })
      .catch(() => {});
  if (!detailCoast)
    json('region')
      .then((w) => {
        detailCoast = land(w);
        schedule();
      })
      .catch(() => {});
  return () => {
    alive = false;
    halt();
    ro.disconnect();
    abort.abort();
    cancelAnimationFrame(frame);
    clearTimeout(scrollStop);
  };
}
