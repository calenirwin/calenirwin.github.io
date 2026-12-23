// All times are seconds. Coordinates measured on the uncut paintings are
// mapped through the camera, including when a narrower phone crop is used.
const { sin, cos, PI, min, max, abs } = Math;
const tau = PI * 2;
const clamp = x => min(1, max(0, x));
const mix = (a, b, t) => a + (b - a) * t;
const fract = x => x - Math.floor(x);
const random = i => fract(sin(i * 75.4321 + 2.71) * 1317.51);

function oval(c, x, y, rx, ry, color) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, tau);
  c.fillStyle = color;
  c.fill();
}

function glow(c, x, y, radius, intensity = 1, color = '#ffba43') {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha *= clamp(intensity);
  const light = c.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(.19, color + '81');
  light.addColorStop(.55, color + '22');
  light.addColorStop(1, color + '00');
  c.fillStyle = light;
  c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  c.restore();
}

function gleam(c, x, y, r) {
  glow(c, x, y, r * 2.2, .34);
  c.save();
  c.translate(x, y);
  c.scale(.66, 1);
  c.beginPath();
  for (let k = 0; k < 4; k++) {
    c.moveTo(0, -r);
    c.quadraticCurveTo(0, 0, r, 0);
    c.lineTo(0, 0);
    c.rotate(.5 * PI);
  }
  c.fillStyle = '#fff5c6';
  c.fill();
  c.restore();
}

function camera(c, bg, kind, t, w, h) {
  const chase = kind === 'fetch';
  const passage = kind === 'story';
  const landscape = passage ? 2043 / 770 : 1672 / 941;
  const ratio = bg.width / bg.height;
  const scale = chase ? 1.125 : 1 + .07 * (.5 - .5 * cos(t * .77));
  const height = max(h, w / ratio) * scale;
  const width = height * ratio;
  // On very wide windows leave enough room below the action for the field.
  const y = (h - height) * (chase ? .63 : passage ? .44 : .51);
  const x = (w - width) * .5 - (chase ? .054 * w * sin(t * 1.1 - 1.45) : 0);
  c.drawImage(bg, x, y, width, height);
  return { x, y, width, height, X: v => x + width / 2 + (v - .5) * height * landscape,
    Y: v => y + v * height, w, h, unit: min(h, w * 1.24) / 790 };
}

function dust(c, frame, t, count, night = false) {
  const { w, h, unit } = frame;
  c.save();
  for (let i = 0; i < count; i++) {
    const z = random(i);
    const phase = random(i + 91) * tau;
    const x = w * fract(random(i + 304) + (night ? 0 : t * .021 * z)) + 10 * sin(phase + t * .5);
    const y = h * fract(random(i + 71) - (night ? 0 : t * .024 * (1 + z))) * (night ? .35 : .94);
    const k = (.5 + .5 * sin(t * (1 + z) * 2 + phase)) ** 2;
    c.globalAlpha = .16 + .76 * k;
    const r = (.6 + 1.4 * z) * unit;
    if (i % 13 === 1) gleam(c, x, y, r * (2 + 2 * k));
    else oval(c, x, y, r, r, night ? '#c1e6ff' : '#ffe7a2');
  }
  c.restore();
}

// A flock of individual seeds spinning on the wind. The seed hangs below
// a curved stem and a fan of translucent filaments.
function seed(c, x, y, r, angle, alpha) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(r, r);
  c.globalAlpha = alpha;
  c.strokeStyle = '#fff3cf';
  c.lineWidth = .09;
  c.beginPath();
  c.moveTo(.23, 1.2);
  c.quadraticCurveTo(.18, .93, 0, 0);
  c.stroke();
  c.lineWidth = .05;
  for (let i = -6; i <= 6; i++) {
    const q = i / 6;
    c.moveTo(0, 0);
    c.quadraticCurveTo(q * .45, -.41, q * .78, -.48 + q * q * .28);
  }
  c.stroke();
  oval(c, .23, 1.29, .088, .24, '#e2b05b');
  c.restore();
}

function ball(c, x, y, r, angle) {
  c.save();
  c.translate(x, y);
  const felt = c.createRadialGradient(-.38*r, -.48*r, .04*r, 0, 0, r);
  for (const [p, tint] of [[0,'#ffffa3'],[.4,'#eff443'],[.8,'#b7ba19'],[.98,'#959415'],[1,'#f8d24a']])
    felt.addColorStop(p, tint);
  oval(c, 0, 0, r, r, felt);
  c.clip();
  c.rotate(angle);
  c.lineWidth = .102 * r;
  c.strokeStyle = '#fffee9';
  c.beginPath();
  for (const d of [-1,1]) {
    c.moveTo(d * .64*r, -r);
    c.bezierCurveTo(-d * .02*r, -.68*r, d * .24*r, .45*r, d * .96*r, .37*r);
  }
  c.stroke();
  c.restore();
}

// Each cel is drawn on a 512 × 341 artboard. The first two numbers locate
// Jasper's mouth in that pose. The third registers paws with the running lane.
const poses = [
  [459, 100, 298], [443, 105, 294], [445, 108, 305], [452, 105, 294],
  [446, 109, 290], [446, 99, 293], [454, 78, 306], [444, 80, 299], [437, 62, 305],
];
function meadow(c, f, t, dog) {
  const { w, h, Y, unit } = f;
  const ground = Y(.717);
  const time = (t + .68) % 4.08 - .68;
  const stride = .405;
  const scale = min(.68 * w, .595 * h) / 512;
  const contact = 1.37;
  const flight = clamp((time - .922) / .915);
  const leap = 4 * flight * (1 - flight);
  const rise = min(.215 * h, ground - scale * 325 - .04 * h);
  const z = max(0, rise) * leap;
  const xAt = s => (.508 + (s - contact) * .439) * w;
  const x = xAt(time);
  const phase = fract((time - .922) / stride + .76);
  const pose = flight > 0 && flight < 1 ? (flight < .13 ? 6 : flight < .24 ? 7 : flight < .75 ? 8 : flight < .89 ? 0 : 1) :
    Math.floor(phase * 8);
  const [mx, my, floor] = poses[pose];
  const left = x - scale * 268;
  // Ease the change from the reaching pose to the forward stride. It
  // keeps the nose and the caught ball on one arc through the landing.
  const landing = flight > .75 && flight < 1 ? (1 - flight) * 4 : 0;
  const top = ground - (floor + landing * 34) * scale - z;
  const ballRadius = 24 * scale;
  const meetX = xAt(contact) + (poses[8][0] - 268) * scale;
  const meetY = ground - (poses[8][2] - poses[8][1]) * scale - max(0, rise);
  const caught = time >= contact;
  const bounce = .666;
  const u = (time - bounce) / (contact - bounce);
  const bx = caught ? left + mx * scale : meetX - (contact - time) * .333 * w;
  const by = caught ? top + my * scale : mix(ground - ballRadius, meetY,
    time < bounce ? 1.02 * (1 - (1 + u) ** 2) : 2.23 * u - 1.23 * u * u);

  dust(c, f, t, 55, true);
  c.save();
  c.globalAlpha = .45 - .33 * leap;
  for (let i = 1; i <= 7; i++)
    oval(c, x + 30 * scale, ground + scale, (45 + i * 24) * scale, 2.9 * i * scale, '#1d180e4d');
  if (!caught) oval(c, bx, ground, ballRadius * 1.6, ballRadius * .3, '#29160c99');
  c.restore();

  // Backlit seed heads break loose as the ball bounces and the paws lift.
  for (let i = 0; i < 44; i++) {
    const age = time - (i < 19 ? bounce : i < 32 ? .9 : 1.78) - random(i) * .085;
    if (age <= 0 || age > 1.65) continue;
    const dx = i < 19 ? meetX - .333 * w * (contact - bounce) : xAt(i < 32 ? .9 : 1.78);
    const px = dx + age * w * (.12 - .41 * random(i + 50));
    const py = ground - h * (.14 + random(i + 20) * .44) * (1 - Math.exp(-age * 2.3));
    seed(c, px, py, unit * (3.5 + random(i + 91) * 6), .6 + sin(i + age * 2), clamp(1.55 - age));
  }
  const sw = dog.width / 3, sh = dog.height / 3;
  c.drawImage(dog, sw * (pose % 3), sh * Math.floor(pose / 3), sw, sh, left, top, 512 * scale, 341 * scale);
  ball(c, bx, by, ballRadius, caught ? 1.1 : time * 8);
  if (abs(time - contact) < .19) gleam(c, bx + ballRadius * .8, by - ballRadius,
    ballRadius * 1.18 * (1 - abs(time - contact) / .19));
  for (let i = 0; i < 23; i++) {
    const depth = random(i + 56);
    const px = fract(1 + random(i + 11) - t * (.09 + .13 * depth));
    const py = fract(random(i + 38) - .051 * t + .041 * sin(t + i));
    seed(c, px * w, py * h, unit * (4 + depth * 10), .47 + sin(t * 2 + i), .76 * sin(PI * py));
  }
}

// Track, reflections and headlights use the same world coordinates, so a
// portrait crop or a rotating phone never separates the wheels from the rail.
function viaduct(c, f, t, train) {
  const { X, Y, height, w, h, unit } = f;
  const width = height * .88, roof = width * train.height / train.width;
  const front = (w + width) * fract(.49 * w / (w + width) + t / 6.15);
  const track = Y(.466);
  const x = front - width, y = track - roof;
  dust(c, f, t, 68, true);
  glow(c, X(.34), Y(.2), height * .13, .19, '#fff6d0');
  const head = front - .021 * width;
  const lamp = y + roof * .65;
  c.save();
  const cone = c.createLinearGradient(head, lamp, head + width * .47, lamp);
  cone.addColorStop(0, '#ffda81aa');
  cone.addColorStop(.36, '#ffda8138');
  cone.addColorStop(1, '#ffdb7800');
  c.fillStyle = cone;
  c.beginPath();
  c.moveTo(head, lamp);
  c.lineTo(head + width * .46, lamp - .77 * roof);
  c.lineTo(head + width * .46, track);
  c.lineTo(head, track);
  c.fill();
  c.drawImage(train, x, y, width, roof);
  glow(c, head, lamp, roof * .65, .8);
  glow(c, x + .017 * width, lamp, roof * .19, .9, '#ff4528');
  for (let i = 0; i < 5; i++) glow(c, x + (.1 + i * .2) * width, y + .49 * roof, .84 * roof, .19);
  // Oblique ripples catch broken strips of the warm carriage windows.
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90; i++) {
    const d = random(i + 80), across = random(i);
    const px = x + across * width + sin(i + t * 4) * 7 * unit;
    if (px < X(.24) || px > X(.987)) continue;
    c.globalAlpha = (.12 + sin(i + 5 * t) * .1) * (1 - d);
    oval(c, px, Y(.737 + d * .18), (3 + d * 26) * unit, 1.3 * unit, '#ffd583');
  }
  c.restore();
  const p = fract(t * .31 + .13);
  if (p < .41) {
    const sx = w * (.83 - p), sy = h * (.02 + .32 * p);
    const tail = c.createLinearGradient(sx, sy, sx + w * .12, sy - h * .038);
    tail.addColorStop(0, '#fff5c9'); tail.addColorStop(1, '#e5f5ff00');
    c.save(); c.globalAlpha = sin(PI * p / .41);
    c.strokeStyle = tail; c.lineWidth = 1.9 * unit;
    c.beginPath(); c.moveTo(sx,sy); c.lineTo(sx+w*.12,sy-h*.038); c.stroke();
    gleam(c, sx, sy, 5 * unit); c.restore();
  }
}

// Curved paths are sampled in camera space. Use the earlier positions as
// the light trail rather than accumulating a bitmap from the previous frame.
function trail(c, point, t, radius, span, intensity) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 68; k++) {
    const age = k / 68;
    const [x, y] = point(t - age * span);
    const a = 1 - age;
    c.globalAlpha = (a ** 1.7) * intensity;
    const r = radius * (.12 + random(k) * .64);
    oval(c, x, y + radius * age * 5 * sin(k * 22 + t * 1.2), r, r, '#ffcd64');
  }
  c.restore();
}

// Four independently shaded wings pivot around the insect's thorax.
function moth(c, x, y, t, size, bank) {
  c.save();
  glow(c, x, y, 2.9 * size, .55);
  c.translate(x, y);
  c.rotate(bank);
  const flap = Math.sin(t * tau * 5);
  for (const d of [-1, 1]) {
    c.save();
    c.scale(size * d * (.64 + .32 * flap + .04 * d), size);
    const wing = c.createLinearGradient(0, 0, 1.28, -.86);
    wing.addColorStop(0,'#ffb328'); wing.addColorStop(.44,'#ffeb8e');
    wing.addColorStop(1,'#fffde9');
    c.fillStyle = wing;
    c.beginPath();
    c.moveTo(0,0);
    c.bezierCurveTo(.12,-.55,.8,-1.54,1.16,-1.38);
    c.bezierCurveTo(1.5,-1.2,1.45,-.08,.48,.02);
    c.bezierCurveTo(1.5,.01,.79,1.3,.32,.77);
    c.quadraticCurveTo(.04,.56,0,0); c.fill();
    c.strokeStyle='#ffca48'; c.lineWidth=.038; c.stroke();
    c.beginPath();c.moveTo(.05, .06);c.lineTo(1.2,-1.15);c.moveTo(.06,.02);c.lineTo(.71,.5);c.stroke();
    c.restore();
  }
  oval(c, 0, .06 * size, .095 * size, size * .57, '#a44b13');
  c.restore();
}

function workshop(c, f, t) {
  const { X, Y, w, height, unit } = f;
  const a = min(w * .32, height * .43);
  const point = v => [X(.497) + a * sin(v * 2.21 - 1.12),
    Y(.311 - .135 * sin(.65 + v * 2.9) + .034 * sin(v * 6.1))];
  const [x, y] = point(t);
  dust(c, f, t, 63);
  glow(c, X(.189), Y(.221), height * .23, .21 + .03 * sin(t * 4));
  // Light travelling through the two lenses follows the butterfly.
  for (const center of [.47,.53]) {
    const ex = X(center), ey = Y(.454), r = .036 * height;
    const dx = (x-ex) / height, dy = (y-ey) / height;
    c.save();
    c.beginPath(); c.arc(ex, ey, r, 0, tau); c.clip();
    const focus = 1 - Math.exp(-40 * (t % 3.8 - .85) ** 2);
    oval(c, ex, ey, r, r, 'rgba(6,10,16,' + (1 - .7 * focus) + ')');
    c.translate(ex + dx * r * .87, ey + dy * r * .93);
    c.scale(1, .07 + .93 * focus);
    glow(c, 0, 0, r * 1.14, .86);
    oval(c, 0, 0, r * .32, r * .32, '#fff4ad');
    oval(c, r * .36, -r * .27, r * .13, r * .13, '#ffffff');
    c.restore();
    glow(c, ex, ey, r * 2.6, .28 * focus);
  }
  glow(c, X(.499), Y(.267), .077 * height, .3 + .23 * cos(t * 8.2));
  trail(c, point, t, 3 * unit, .53, .91);
  moth(c, x, y, t, min(w*.053, height * .038), cos(t * 2.21 - 1.12) * .77);
  glow(c, x, Y(.829), height * .12, .23);
}

function storybook(c, f, t) {
  const { X, Y, w, height, unit } = f;
  const radius = min(w * .38, height * .344);
  const source = X(.5);
  const spell = v => {
    const a = fract(.272 * v + .04);
    return [source + radius * sin(2.55 * tau * a) * sin(PI * a), Y(.775 - .69 * a)];
  };
  const p = fract(.272 * t + .04);
  dust(c, f, t, 72);
  glow(c, source, Y(.724), height * .267, .41 + .17 * sin(t * 5));
  glow(c, X(.626), Y(.178), height * .17, .26);
  for (let i=0; i < 105; i++) {
    const age = fract(random(i) + t * (.19 + .27 * random(i + 23)));
    const dx = sin(3 * t + i) * .16 + random(i + 112) * 2 - 1;
    const x = source + dx * radius * Math.sqrt(age) * 1.4;
    const y = Y(.786 - age * .677);
    c.save();
    c.globalAlpha = clamp(1.32 - age) * (.6 + .35 * cos(t * 9 + i * 17));
    if (i % 5 === 0) gleam(c, x, y, (4 + random(i + 66) * 7) * unit);
    else {
      c.translate(x, y); c.rotate(t * 2 + i);
      c.fillStyle = '#ffdb64'; c.fillRect(0, 0, cos(i + 4*t) * 5 * unit, 3 * unit);
    }
    c.restore();
  }
  const [x,y] = spell(t);
  c.save();
  c.globalAlpha = clamp((1-p)*10);
  trail(c, spell, t, 5.5 * unit, min(.63, p / .272), .88);
  glow(c, x, y, unit * 77, .62);
  gleam(c, x, y, unit * 15);
  c.restore();
}

// Folded paper model in local coordinates, turned and banked in three
// dimensions. Project its separate faces and draw the farthest one first.
const folds = [
  [1.1,0,0], [-.9,-.13,-.95], [-.57,-.02,-.085], [-.75,.35,0],
  [-.57,-.02,.085], [-.9,-.13,.95],
];
function plane(c, x, y, size, pitch, bank, yaw) {
  const vertices = folds.map(([a,b,d]) => {
    const up = b * cos(bank) - d * sin(bank);
    const z = d * cos(bank) + b * sin(bank);
    const u = a * cos(yaw) + z * sin(yaw);
    const depth = z * cos(yaw) - a * sin(yaw);
    const mag = size / (1 - depth * .21);
    return [x + mag * (u * cos(pitch) - up * sin(pitch)),
      y + mag * (u * sin(pitch) + up * cos(pitch)), depth];
  });
  const faces = [['#fff9d2','#d2a968'],['#cc9746','#96663c'],['#f2cf94','#ab7640'],['#fff9df','#dfb76a']]
    .map((ink,i) => ({ ink, a: vertices[0], b: vertices[i+1], d: vertices[i+2] }))
    .sort((l,r) => (l.b[2]+l.d[2]) - (r.b[2]+r.d[2]));
  for (const {ink, a, b, d} of faces) {
    const paper = c.createLinearGradient(a[0], a[1], b[0], b[1]);
    paper.addColorStop(0,ink[0]); paper.addColorStop(.68,ink[0]); paper.addColorStop(1,ink[1]);
    c.beginPath(); c.moveTo(a[0],a[1]); c.lineTo(b[0],b[1]); c.lineTo(d[0],d[1]); c.closePath();
    c.fillStyle=paper; c.fill();
    c.strokeStyle='#fff6cfbe'; c.lineWidth=.72; c.stroke();
  }
}

function desk(c, f, t) {
  const { w, height, X, Y, unit } = f;
  const p = fract(t / 3.87);
  const point = u => {
    const r = min(.56*w, height*.537);
    return [X(.49) + r * (.76 - 1.58*u - .62*cos(u*tau*1.53)),
      Y(.725 - .718 * u - .165 * sin(tau * 1.67 * u))];
  };
  dust(c, f, t, 64, true);
  const [x,y] = point(p), [xx,yy] = point(p+.001);
  const yaw = .18 + .74 * p;
  glow(c, X(.69), Y(.424), height * .29, .24 + .05*sin(2*t));
  c.save();
  c.globalAlpha = min(1, p * 12, (1-p)*9);
  trail(c, point, p, 3.7 * unit, min(.147,p), .97);
  glow(c, x, y, 92 * unit * (1-p), .23);
  plane(c, x, y, min(w*.15,height*.109) * (1-.89*p), Math.atan2(yy-y,xx-x),
    .52 + .89*sin(tau * (p * 1.39 + .02)), yaw);
  c.restore();
  // Backlit dust in the light from the desk lamp.
  for (let i=0; i<54; i++) {
    const a = fract(random(i+3) + .073*t);
    const px = X(.476 + .22*random(i) + .015*sin(t+i));
    const py = Y(.812 - .35*a);
    c.save(); c.globalAlpha = .83 * sin(PI*a);
    oval(c, px, py, unit*1.4,unit*1.4,'#fff0c1'); c.restore();
  }
}

const films = { fetch: meadow, story: viaduct, work: workshop, reading: storybook, writing: desk };
export function project(canvas, kind, background, actor, still) {
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw new Error('Canvas unavailable');
  const start = performance.now();
  let animation, w, h;
  function size() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    // Limit backing-store memory and overdraw on large / high-DPI screens.
    const dpi = min(devicePixelRatio || 1, 2, Math.sqrt(2250000 / (w*h)));
    canvas.width = Math.round(w*dpi); canvas.height = Math.round(h*dpi);
    c.setTransform(dpi,0,0,dpi,0,0);
    if (still) frame(start + 1250);
  }
  function frame(now) {
    const t = max(0, now - start) * .001;
    if (w && h) {
      const view = camera(c,background,kind,t,w,h);
      films[kind](c,view,t,actor);
    }
    if (!still) animation = requestAnimationFrame(frame);
  }
  size();
  if (!still) frame(start);
  window.addEventListener('resize', size);
  return () => {
    window.removeEventListener('resize', size);
    cancelAnimationFrame(animation);
  };
}
