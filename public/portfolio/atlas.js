import { geoConicConformal, geoPath, geoGraticule10, feature, mesh } from './vendor/geo.js';
import { scenes, safeFields } from './content.js';
const locations = [
  ['spokane', [-117.39178, 47.68526]],
  ['trent', [-78.28956, 44.35776]],
  ['ministry', [-78.3333, 44.3011]],
  ['queens', [-76.495, 44.225]],
  ['toronto', [-79.3833, 43.65]],
];
const stops = locations.map(([key, pos]) => ({
  ...safeFields(scenes.stops.find((stop) => stop.key === key) || {}),
  key,
  pos,
}));
// Before zooming in, the map names the two places rather than every town.
const regions = [
  ['Washington', [-118.4, 45.6]],
  ['Ontario', [-85.2, 49.6]],
];
const cityZoom = 2.2;
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Hand-placed map ornaments: ranges drawn as little peaks, forests as pines.
const peaks = [
  [-121.7, 46.9],
  [-121.2, 44.3],
  [-122.2, 41.4],
  [-118.6, 48.9],
  [-116.2, 49.8],
  [-115.3, 51.3],
  [-117.6, 52.6],
  [-119.6, 53.9],
  [-113.6, 48.6],
  [-111.4, 46.6],
  [-110.6, 44.2],
  [-109.3, 42.5],
  [-106.6, 40.2],
  [-105.6, 38.6],
  [-107.2, 37.3],
  [-106.3, 35.6],
  [-114.6, 44.9],
  [-112.8, 41.1],
  [-120.3, 57.1],
  [-123.4, 58.9],
  [-127.5, 55.2],
  [-131.6, 60.3],
  [-81.6, 36.6],
  [-79.6, 38.4],
  [-77.9, 40.3],
  [-75.1, 42.2],
  [-74.1, 44.1],
  [-71.4, 44.3],
  [-83.4, 35.1],
  [-68.8, 46.6],
];
const pines = [
  [-95, 52.6],
  [-91.5, 50.2],
  [-87.6, 49.7],
  [-84.6, 48.9],
  [-80.6, 49.6],
  [-77.4, 48.1],
  [-74.5, 50.4],
  [-70.5, 49.2],
  [-100.6, 55.5],
  [-105.4, 57.2],
  [-110.2, 58.3],
  [-97.5, 57.7],
  [-89.4, 52.9],
  [-82.7, 51.7],
  [-78.6, 46.2],
  [-123.6, 49.8],
  [-122.8, 52.6],
  [-117.4, 47.9],
  [-116.4, 47.1],
  [-94.2, 47.4],
  [-89.6, 46.2],
  [-85.4, 45.8],
];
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
let coast, detailCoast, geography, grain;
// A small, fixed paper grain shared by every map.
function paper() {
  if (grain) return grain;
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const g = c.getContext('2d'),
    img = g.createImageData(160, 160);
  let s = 17;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (s * 16807) % 2147483647;
    const v = (s / 2147483647) * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 12;
  }
  g.putImageData(img, 0, 0);
  return (grain = c);
}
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
    '<div class="atlas-page"><button class="to-map" data-v="globe" hidden><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>Map</button>' +
    '<div class="globe-view"><div class="map"><canvas tabindex="0" role="application" aria-label="Map of North America. Drag to move. Scroll or use plus and minus to zoom. Left and right keys change chapters."></canvas><div class="pins"></div>' +
    '<div class="zoom"><button data-zoom="in" aria-label="Zoom in">+</button><button data-zoom="out" aria-label="Zoom out">−</button><button data-zoom="all" aria-label="Show full route" title="Show full route"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.7"/><path d="M12 0v5M12 19v5M0 12h5M19 12h5"/></svg></button><button data-v="flat" aria-label="Show as a timeline" title="Timeline"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg></button></div></div>' +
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
  // The view is a centre in longitude and latitude plus a zoom over the fitted continent.
  const overview = [-98.5, 46.5, 1];
  let view = overview.slice(),
    w = 0,
    h = 0,
    base = 1,
    frame = 0,
    travel = 1,
    travelFrom = index,
    scrollStop,
    wheeling = 0,
    presses = new Map();
  const proj = geoConicConformal().parallels([33, 58]).rotate([97, 0]),
    path = geoPath(proj, ctx),
    grid = geoGraticule10();
  let colour, accent, ink, ground, titleFace;
  const snap = { canvas: document.createElement('canvas'), ok: false };
  function palette() {
    const s = getComputedStyle(document.documentElement);
    colour = s.getPropertyValue('--tint').trim();
    accent = s.getPropertyValue('--deep').trim();
    ink = s.getPropertyValue('--ink').trim();
    ground = s.getPropertyValue('--paper').trim();
    titleFace = s.getPropertyValue('--title-face').trim() || 'serif';
    snap.ok = false;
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
    // Spokane to the Atlantic, with room for the far north and the Gulf.
    proj.scale(1).translate([0, 0]);
    const a = proj([-126, 50]),
      b = proj([-62, 44]),
      c = proj([-98, 60]),
      e = proj([-98, 27]);
    snap.ok = false;
    base = Math.min((w * 0.92) / Math.abs(b[0] - a[0]), (h * 0.9) / Math.abs(e[1] - c[1]));
    schedule();
  }
  function aim() {
    proj
      .scale(base * view[2])
      .translate([0, 0])
      .clipExtent(null);
    const p = proj([view[0], view[1]]);
    proj.translate([w / 2 - p[0], h / 2 - p[1]]);
    // Only trace what is on screen, so zoomed-in views stay quick.
    proj.clipExtent([
      [-30, -30],
      [w + 30, h + 30],
    ]);
  }
  function schedule() {
    if (!frame && alive && !flat) frame = requestAnimationFrame(draw);
  }
  // Theme colours are hex; mix them here because not every canvas accepts color-mix().
  const rgb = (c) => {
    if (c === 'transparent') return null;
    if (c.startsWith('rgb'))
      return c
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number);
    let x = c.replace('#', '');
    if (x.length === 3) x = [...x].map((d) => d + d).join('');
    return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16));
  };
  const mix = (a, b, t) => {
    const p = rgb(a),
      q = rgb(b);
    if (!q) return 'rgba(' + p.join(',') + ',' + t + ')';
    return 'rgb(' + p.map((v, i) => Math.round(v * t + q[i] * (1 - t))).join(',') + ')';
  };
  function shape(item, fill, stroke, lw, dash) {
    ctx.beginPath();
    path(item);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = lw;
      ctx.strokeStyle = stroke;
      ctx.setLineDash(dash || []);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  function peak([x, y], s) {
    ctx.beginPath();
    ctx.moveTo(x - s, y + s * 0.55);
    ctx.lineTo(x - s * 0.15, y - s * 0.75);
    ctx.lineTo(x + s * 0.2, y - s * 0.2);
    ctx.lineTo(x + s * 0.45, y - s * 0.55);
    ctx.lineTo(x + s, y + s * 0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - s * 0.15, y - s * 0.75);
    ctx.lineTo(x - s * 0.05, y + s * 0.1);
    ctx.stroke();
  }
  function pine([x, y], s) {
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s * 0.45, y + s * 0.35);
    ctx.lineTo(x - s * 0.45, y + s * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - s * 0.06, y + s * 0.3, s * 0.12, s * 0.3);
  }
  // A gentle arc between two stops, lifted to the north.
  function arc(a, b) {
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [a, [m[0], m[1] - d * 0.32], b];
  }
  function along([a, c, b], t) {
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
  }
  function draw(now = performance.now()) {
    frame = 0;
    if (!alive || flat || !w || !h) return;
    aim();
    const z = view[2];
    ctx.clearRect(0, 0, w, h);
    // While the map moves, reuse the last finished picture, moved and scaled to fit, and paint the full map once it settles.
    const busy = presses.size > 0 || fly.active || wheeling;
    if (busy && snap.ok) {
      const now = [proj.scale(), proj.translate()];
      proj.scale(snap.scale).translate(snap.translate);
      const a = proj([view[0], view[1]]);
      proj.scale(now[0]).translate(now[1]);
      const k = now[0] / snap.scale;
      ctx.fillStyle = mix(colour, ground, 0.1);
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(k, k);
      ctx.translate(-a[0], -a[1]);
      ctx.drawImage(snap.canvas, 0, 0, w, h);
      ctx.restore();
    } else {
      // Sea: the theme's ground, lit from the north west, with engraved swell lines.
      const sea = ctx.createLinearGradient(0, 0, w, h);
      sea.addColorStop(0, mix(colour, ground, 0.16));
      sea.addColorStop(1, mix(colour, ground, 0.04));
      ctx.fillStyle = sea;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = mix(colour, 'transparent', 0.16);
      ctx.lineWidth = 1;
      for (let y = 0; y < h; y += 26) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 12) ctx.lineTo(x, y + Math.sin(x / 38 + y) * 2.2);
        ctx.stroke();
      }
      shape(grid, null, mix(ink, 'transparent', 0.08), 0.6);
      const layer = (z > 2.4 && !busy && detailCoast) || coast;
      if (layer) {
        // Coastal ripples, then the land itself.
        if (!busy)
          for (const [k, a] of [
            [13, 0.07],
            [8, 0.12],
            [4, 0.2],
          ])
            shape(layer.ground, null, mix(colour, 'transparent', a), k);
        const fields = ctx.createLinearGradient(0, 0, 0, h);
        fields.addColorStop(0, mix(mix(ink, colour, 0.62), ground, 0.86));
        fields.addColorStop(0.6, mix(mix(ink, accent, 0.55), ground, 0.86));
        fields.addColorStop(1, mix(mix(accent, colour, 0.62), ground, 0.82));
        ctx.save();
        if (!busy) {
          ctx.shadowColor = '#0008';
          ctx.shadowBlur = 10;
          ctx.shadowOffsetY = 4;
        }
        shape(layer.ground, fields);
        ctx.restore();
        if (!busy) {
          ctx.save();
          ctx.beginPath();
          path(layer.ground);
          ctx.clip();
          ctx.globalCompositeOperation = 'overlay';
          ctx.fillStyle = ctx.createPattern(paper(), 'repeat');
          ctx.fillRect(0, 0, w, h);
          ctx.globalCompositeOperation = 'source-over';
          // A soft inner edge so the land reads as raised paper.
          shape(layer.ground, null, mix(ground, 'transparent', 0.22), 7);
          ctx.restore();
        }
        shape(layer.ground, null, mix(ground, 'transparent', 0.7), 1.2);
        shape(layer.borders, null, mix(ground, 'transparent', 0.55), 1.1, [5, 4]);
        if (geography) {
          if (z > 1.3) shape(geography.states, null, mix(ground, 'transparent', 0.25), 0.7, [1.5, 3]);
          shape(geography.rivers, null, mix(colour, ground, 0.45), z > 4 ? 1.4 : 0.9);
          shape(geography.lakes, mix(colour, ground, 0.16), mix(ground, 'transparent', 0.7), 0.9);
        }
        // Ornaments: ranges and forests, in the theme's ink.
        const s = clamp(5 * Math.sqrt(z), 5, 14);
        ctx.strokeStyle = mix(ground, 'transparent', 0.6);
        ctx.lineWidth = 1.3;
        ctx.lineJoin = 'round';
        for (const p of peaks) {
          const q = proj(p);
          if (q[0] > -20 && q[0] < w + 20 && q[1] > -20 && q[1] < h + 20) peak(q, s);
        }
        ctx.fillStyle = mix(colour, ground, 0.55);
        for (const p of pines) {
          const q = proj(p);
          if (q[0] > -20 && q[0] < w + 20 && q[1] > -20 && q[1] < h + 20) {
            pine([q[0] - s * 0.6, q[1]], s * 0.9);
            pine([q[0] + s * 0.5, q[1] + s * 0.35], s * 0.75);
          }
        }
      }
      if (!busy) {
        // Keep this finished picture to slide around while the map moves.
        if (snap.canvas.width !== canvas.width || snap.canvas.height !== canvas.height) {
          snap.canvas.width = canvas.width;
          snap.canvas.height = canvas.height;
        }
        const g = snap.canvas.getContext('2d');
        g.clearRect(0, 0, canvas.width, canvas.height);
        g.drawImage(canvas, 0, 0);
        snap.scale = proj.scale();
        snap.translate = proj.translate();
        snap.ok = !!layer;
      }
    }
    // The route: travelled legs in ink, the next legs as marching dashes.
    const pts = stops.map((s) => proj(s.pos));
    ctx.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      const curve = arc(pts[i - 1], pts[i]);
      ctx.beginPath();
      ctx.moveTo(...curve[0]);
      ctx.quadraticCurveTo(...curve[1], ...curve[2]);
      const done = i <= index;
      ctx.strokeStyle = mix(colour, ground, 0.55);
      ctx.globalAlpha = done ? 1 : 0.75;
      ctx.lineWidth = done ? 2.6 : 1.8;
      ctx.setLineDash(done ? [] : [5, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    // A small lantern travels the leg to the chosen stop.
    if (travel < 1 && index !== travelFrom) {
      const a = Math.min(index, travelFrom),
        b = Math.max(index, travelFrom),
        k = index > travelFrom ? travel : 1 - travel;
      const seg = clamp(Math.floor(a + (b - a) * k), a, b - 1),
        local = a + (b - a) * k - seg || 0,
        p = along(arc(pts[seg], pts[seg + 1]), local);
      const glow = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 16);
      glow.addColorStop(0, accent);
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(p[0] - 16, p[1] - 16, 32, 32);
    }
    // Compass rose.
    const cx = w - 46,
      cy = 46;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = mix(ink, 'transparent', 0.5);
    ctx.fillStyle = mix(accent, 'transparent', 0.85);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.stroke();
    for (let q = 0; q < 4; q++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(5, 0);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = ink;
    ctx.font = '600 11px Mona, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', 0, -31);
    ctx.restore();
    // Region names until you zoom in far enough for the towns.
    if (z < cityZoom) {
      ctx.textAlign = 'center';
      ctx.font = 'italic 500 ' + Math.round(clamp(15 * Math.sqrt(z), 14, 22)) + 'px ' + titleFace;
      for (const [name, at] of regions) {
        const p = proj(at),
          half = ctx.measureText(name).width / 2 + 8;
        p[0] = clamp(p[0], half + 24, w - half - 8);
        ctx.lineWidth = 4;
        ctx.strokeStyle = mix(ink, 'transparent', 0.8);
        ctx.strokeText(name, p[0], p[1]);
        ctx.fillStyle = ground;
        ctx.fillText(name, p[0], p[1]);
      }
    }
    // Pins and labels. Nearby campuses share a pin until zoom brings them apart.
    let occupied = [];
    for (const i of [index, ...[0, 1, 2, 3, 4].filter((i) => i !== index)]) {
      const p = pts[i],
        dot = dots[i];
      dot.hidden =
        p[0] < 12 ||
        p[0] > w - 12 ||
        p[1] < 12 ||
        p[1] > h - 12 ||
        occupied.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 34);
      if (!dot.hidden) {
        occupied.push(p);
        dot.style.left = p[0] + 'px';
        dot.style.top = p[1] + 'px';
        dot.classList.toggle('on', i === index);
        if (z >= cityZoom) {
          const m = stops[i].city;
          ctx.font = (i === index ? '600 15px' : '500 13px') + ' Mona, sans-serif';
          if (i !== index && stops[i].city === stops[index].city) continue;
          ctx.textAlign = 'center';
          const pad = ctx.measureText(m).width * 0.5 + 5;
          const bx = clamp(p[0], pad, w - pad),
            by = p[1] < 58 ? p[1] + 32 : p[1] - 20;
          ctx.lineWidth = 4;
          ctx.strokeStyle = mix(ink, 'transparent', 0.85);
          ctx.strokeText(m, bx, by);
          ctx.fillStyle = ground;
          ctx.fillText(m, bx, by);
        }
      }
    }
  }
  // Nothing animates while the map is still; it only redraws when it moves.
  function fly(target, ms = 650) {
    const a = view.slice(),
      start = performance.now();
    fly.active = true;
    travel = 0;
    function step(t) {
      if (!alive) return;
      const k = reduced() ? 1 : clamp((t - start) / ms, 0, 1),
        s = k * k * (3 - 2 * k);
      view = [
        a[0] + (target[0] - a[0]) * s,
        a[1] + (target[1] - a[1]) * s,
        Math.exp(Math.log(a[2]) * (1 - s) + Math.log(target[2]) * s),
      ];
      travel = s;
      if (k < 1) requestAnimationFrame(step);
      else {
        fly.active = false;
        travel = 1;
        travelFrom = index;
      }
      schedule();
    }
    requestAnimationFrame(step);
  }
  function locate(i) {
    const [lng, lat] = stops[i].pos;
    fly([lng, lat, i === 0 ? 2.4 : i === 4 ? 4.2 : 6.5]);
  }
  function select(i) {
    if (i !== index) travelFrom = index;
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
    $('.to-map').hidden = !flat;
    if (flat) slide(index, true);
    else {
      size();
      locate(index);
    }
  }
  function magnify(scale) {
    view = [view[0], view[1], clamp(scale, 0.8, 14)];
    schedule();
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
  $('[data-zoom=in]').onclick = () => fly([view[0], view[1], clamp(view[2] * 1.7, 0.8, 14)], 380);
  $('[data-zoom=out]').onclick = () => fly([view[0], view[1], clamp(view[2] / 1.7, 0.8, 14)], 380);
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
      clearTimeout(wheeling);
      wheeling = setTimeout(() => {
        wheeling = 0;
        schedule();
      }, 160);
      magnify(view[2] * Math.exp(-clamp(e.deltaY, -140, 140) * 0.0022));
    },
    { passive: false },
  );
  const pinch = () => {
    const a = [...presses.values()];
    return a.length < 2 ? 0 : Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
  };
  bind(canvas, 'pointerdown', (e) => {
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
      magnify((view[2] * pinch()) / d);
      return;
    }
    aim();
    const c = proj.invert([w / 2 - (e.clientX - old[0]), h / 2 - (e.clientY - old[1])]);
    if (c) view = [clamp(c[0], -140, -50), clamp(c[1], 18, 66), view[2]];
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
      magnify(view[2] * (e.key === '-' ? 0.7 : 1.5));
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
    json('world')
      .then((w) => {
        coast = land(w);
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
    ro.disconnect();
    abort.abort();
    cancelAnimationFrame(frame);
    clearTimeout(scrollStop);
    clearTimeout(wheeling);
  };
}
