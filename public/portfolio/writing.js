import { scenes, escapeText } from './content.js';
// The two notes use constructed data. No site requests or train telemetry.
function rail(el) {
  const elCanvas = el.querySelector('canvas'),
    ctx = elCanvas.getContext('2d');
  const input = el.querySelector('input'),
    out = el.querySelector('output');
  let mm = 12;
  const lenses = el.querySelectorAll('[data-lens]');
  lenses.forEach(
    (b) =>
      (b.onclick = () => {
        mm = +b.dataset.lens;
        draw();
      }),
  );
  input.oninput = draw;
  let seed = 9823;
  function rnd() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const pts = [];
  const pt = (x, y, z, t = 0) => pts.push([x, y, z, t]);
  function seg(x0, y0, z0, x1, y1, z1, n, c) {
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, c);
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 17500; i++) {
      let z = 3 + rnd() * 300;
      pt(s * (rnd() * 18 + 0.1), rnd() * 0.09, z, 0);
    }
    for (let z = 2; z < 310; z += 0.16) pt(0.718 * s, 0.16, z, 2);
    for (let z = 6; z < 310; z += 0.7) seg(-1.32, 0.04, z, 1.32, 0.04, z, 24, 1);
    for (let i = 0; i < 105; i++) {
      const x = (5 + rnd() * 16) * s,
        z = 6 + rnd() * 280,
        h = rnd() * 9 + 4;
      for (let j = 0; j < 130; j++) {
        const t = rnd(),
          th = rnd() * 6.283,
          r = rnd() * t * 3.6;
        pt(x + r * Math.cos(th), h * (1 - t) + 1, z + r * Math.sin(th), rnd() < 0.12 ? 1 : 0);
      }
      seg(x, 0, z, x, h, z, 70, 1);
    }
    for (let z = 13; z < 310; z += 18) {
      seg(s * 3.5, 0, z, s * 3.5, 5.8, z, 60, 2);
      seg(s * 3.5, 5.8, z, 0, 5.8, z, 45, 2);
      seg(s * 3.5, 4.4, z, s * 2, 5.8, z, 30, 1);
      seg(s * 3.5, 5.65, z, s * 3.5, 5.65, z + 18, 105, 1);
    }
  }
  const layers = [0, 1, 2].map((k) => pts.filter((t) => t[3] === k));
  function draw() {
    const d = +input.value,
      w = elCanvas.clientWidth,
      h = elCanvas.clientHeight,
      r = Math.min(2, devicePixelRatio);
    if (!w || !h) return;
    elCanvas.width = w * r;
    elCanvas.height = h * r;
    ctx.setTransform(r, 0, 0, r, 0, 0);
    const f = (mm * w) / 12,
      H = h * 0.4,
      deep = getComputedStyle(document.documentElement).getPropertyValue('--deep').trim();
    const sky = ctx.createRadialGradient(w * 0.5, H, 0, w * 0.5, H, w * 0.62);
    sky.addColorStop(0, '#1b405c');
    sky.addColorStop(1, '#06101f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    layers.forEach((layer, k) => {
      ctx.fillStyle = ['#4f94bc74', '#93d7fb99', '#daefffdd'][k];
      ctx.beginPath();
      for (const [x, y, z] of layer) {
        const X = w * 0.5 + (f * x) / z,
          Y = H + (f * (1.9 - y)) / z;
        if (X < -3 || X > w + 3 || Y < -3 || Y > h + 3) continue;
        const rad = Math.max(0.74, Math.min(2.05, (f * 0.019) / z)) + k * 0.22;
        ctx.rect(X - rad / 2, Y - rad / 2, rad, rad);
      }
      ctx.fill();
    });
    const sz = f / d,
      cx = w * 0.5,
      cy = H + sz * 0.42;
    ctx.fillStyle = deep;
    ctx.fillRect(cx - sz / 2, cy - sz / 2, sz, sz);
    ctx.strokeStyle = deep;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy - sz / 2 - 3);
    ctx.lineTo(cx, H - h * 0.18);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '14px Plex, monospace';
    ctx.fillText(d + ' m', cx, H - h * 0.18 - 8);
    const px = (2048 * mm) / (12 * d);
    out.textContent = d + ' m';
    el.querySelector('#across').textContent = px.toFixed(1) + ' px';
    el.querySelector('#field').textContent = ((12 * d) / mm).toFixed(1) + ' m';
    el.querySelector('#fov').textContent = ((2 * Math.atan(6 / mm) * 180) / Math.PI).toFixed(1) + '°';
    lenses.forEach((b) => b.setAttribute('aria-pressed', mm === +b.dataset.lens));
  }
  return draw;
}
function anomalies(el) {
  const c = el.querySelector('canvas'),
    ctx = c.getContext('2d'),
    range = el.querySelector('input');
  const N = 180;
  const base = (i) => 0.58 * Math.sin(i * 0.118) + 0.18 * Math.cos(i * 0.233) + 0.00055 * i;
  const series = Array.from(
    { length: N },
    (_, i) =>
      base(i) +
      0.105 * Math.sin(9 * i) +
      0.108 * Math.cos(5 * i) +
      0.148 * Math.sin(2 * i) +
      ({ 24: 0.64, 58: -0.97, 109: 0.84, 150: 0.46 }[i] || 0),
  );
  const fixed = el.querySelectorAll('[data-base]');
  let follow = false;
  fixed.forEach(
    (b) =>
      (b.onclick = () => {
        follow = b.dataset.base === 'moving';
        draw();
      }),
  );
  range.oninput = draw;
  function draw() {
    const d = +range.value,
      w = c.clientWidth,
      h = c.clientHeight,
      r = Math.min(devicePixelRatio, 2);
    if (!w || !h) return;
    c.width = w * r;
    c.height = h * r;
    ctx.setTransform(r, 0, 0, r, 0, 0);
    const x = (i) => (i * (w - 42)) / (N - 1) + 21,
      y = (v) => h * 0.535 - v * h * 0.285,
      b = (i) => (follow ? base(i) : 0);
    ctx.fillStyle = '#08172b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#76a8cc23';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < N; i += 10) {
      ctx.moveTo(x(i), 0);
      ctx.lineTo(x(i), h);
    }
    for (let i = -1.5; i <= 1.5; i += 0.25) {
      ctx.moveTo(2, y(i));
      ctx.lineTo(w - 2, y(i));
    }
    ctx.stroke();
    const deep = getComputedStyle(document.documentElement).getPropertyValue('--deep').trim();
    ctx.beginPath();
    for (let i = 0; i < N; i++) ctx.lineTo(x(i), y(b(i) + d));
    for (let i = N - 1; i >= 0; i--) ctx.lineTo(x(i), y(b(i) - d));
    ctx.closePath();
    ctx.fillStyle = '#7ed9fa21';
    ctx.fill();
    ctx.strokeStyle = '#9edcff77';
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < N; i++) ctx.lineTo(x(i), y(b(i)));
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = '#87cdfa';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    series.forEach((v, i) => ctx.lineTo(x(i), y(v)));
    ctx.strokeStyle = '#d7edff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    const flagged = [];
    series.forEach((v, i) => {
      if (Math.abs(v - b(i)) <= d) return;
      flagged.push(i);
      ctx.fillStyle = deep;
      ctx.beginPath();
      ctx.arc(x(i), y(v), 4, 0, Math.PI * 2);
      ctx.fill();
    });
    el.querySelector('output').textContent = '±' + d.toFixed(2);
    el.querySelector('#flagged').textContent = flagged.length;
    el.querySelector('#found').textContent =
      flagged.filter((i) => [24, 58, 109, 150].includes(i)).length + ' / 4';
    el.querySelector('#other').textContent = flagged.filter((i) => ![24, 58, 109, 150].includes(i)).length;
    fixed.forEach((b) => b.setAttribute('aria-pressed', follow === (b.dataset.base === 'moving')));
  }
  return draw;
}
export function writing(sub, el) {
  const other = sub === 'signal';
  const stats = other
    ? [
        ['flagged', 'Flagged'],
        ['found', 'Spikes found'],
        ['other', 'Other points'],
      ]
    : [
        ['across', 'Marker width'],
        ['field', 'Scene width'],
        ['fov', 'Field of view'],
      ];
  const entry = other ? scenes.signal : scenes.lens;
  const prose = '<h1>' + escapeText(entry.title) + '</h1>' +
    entry.copy.map(p => '<p>' + escapeText(p) + '</p>').join('') +
    '<details><summary>' + escapeText(entry.summary) + '</summary><p>' + escapeText(entry.detail) + '</p></details>';
  el.innerHTML =
    '<div class="notes"><div class="tabs"><a href="#writing/lens" aria-current="' +
    !other +
    '">Rail vision</a><a href="#writing/signal" aria-current="' +
    other +
    '">Anomaly detection</a><a href="/blog/">Blog</a></div>' +
    '<div class="paper"><article>' +
    prose +
    '</article>' +
    '<div class="demo"><canvas role="img" aria-label="' +
    (other
      ? 'A noisy wave. Highlighted points fall outside the shaded band.'
      : 'A simulated view down a railway with a bright square target.') +
    '"></canvas>' +
    '<div class="metrics" aria-live="polite">' +
    stats.map((a) => '<div><strong id="' + a[0] + '"></strong><span>' + a[1] + '</span></div>').join('') +
    '</div>' +
    '<label for="tune">' +
    (other ? 'Band width' : 'Distance') +
    ' <output for="tune"></output></label><input id="tune" type="range" ' +
    (other ? 'min=".1" max="1.5" step=".01" value=".36"' : 'min="20" max="200" step="5" value="50"') +
    '>' +
    '<div class="lens"><span>' +
    (other ? 'Baseline' : 'Focal length') +
    '</span><div class="tabs">' +
    (other
      ? '<button data-base="fixed">Fixed</button><button data-base="moving">Wave</button>'
      : [12, 25, 35].map((n) => '<button data-lens="' + n + '">' + n + ' mm</button>').join('')) +
    '</div></div></div></div></div>';
  const draw = (other ? anomalies : rail)(el),
    ro = new ResizeObserver(draw);
  ro.observe(el.querySelector('canvas'));
  window.addEventListener('skin', draw);
  draw();
  return () => {
    ro.disconnect();
    window.removeEventListener('skin', draw);
  };
}
