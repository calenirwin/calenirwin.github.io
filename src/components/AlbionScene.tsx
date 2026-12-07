import { useEffect, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react';

// The home landscape, drawn in code: a lake below a castle crag, standing stones and
// an old pine, framed in an arched window. Every shape comes from the functions
// below (a seeded generator, so server and browser draw the same thing). Layers
// drift apart with the pointer and the scroll; mist, water, grass and birds move on
// their own in CSS. Everything is still under reduced motion and before hydration.

const W = 1000;
const H = 1250;

/** Small deterministic PRNG (mulberry32), so the scene is identical on every render. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** A ridge line from x0 to x1: layered sine waves plus seeded jitter, closed down to `floor`. */
function ridge(seed: number, base: number, amp: number, opts: { x0?: number; x1?: number; step?: number; floor?: number; lift?: (x: number) => number } = {}) {
  const { x0 = -40, x1 = W + 40, step = 14, floor = H, lift = () => 0 } = opts;
  const rand = rng(seed);
  const p1 = rand() * 6.28, p2 = rand() * 6.28;
  const pts: string[] = [];
  for (let x = x0; x <= x1; x += step) {
    const y = base - lift(x)
      - amp * (0.55 * Math.sin(x / 140 + p1) + 0.3 * Math.sin(x / 53 + p2) + 0.15 * (rand() - 0.5) * 2);
    pts.push(`${r1(x)},${r1(y)}`);
  }
  return `M${x0},${floor} L${pts.join(' L')} L${x1},${floor} Z`;
}

/** Pines along a ridge: narrow stacked triangles, sized by distance. */
function pines(seed: number, xs: [number, number], yAt: (x: number) => number, count: number, size: number) {
  const rand = rng(seed);
  return Array.from({ length: count }, () => {
    const x = xs[0] + rand() * (xs[1] - xs[0]);
    const h = size * (0.6 + rand() * 0.6);
    const y = yAt(x) + 4;
    const w = h * 0.32;
    return `M${r1(x)},${r1(y - h)} L${r1(x + w * 0.55)},${r1(y - h * 0.55)} L${r1(x + w * 0.3)},${r1(y - h * 0.55)} L${r1(x + w)},${r1(y)} L${r1(x - w)},${r1(y)} L${r1(x - w * 0.3)},${r1(y - h * 0.55)} L${r1(x - w * 0.55)},${r1(y - h * 0.55)} Z`;
  }).join(' ');
}

/** Grass: curved blades rooted along the bottom, grouped so each group can sway. */
function grass(seed: number, x0: number, x1: number, y: number, count: number, height: number) {
  const rand = rng(seed);
  return Array.from({ length: count }, () => {
    const x = x0 + rand() * (x1 - x0);
    const h = height * (0.45 + rand() * 0.7);
    const lean = (rand() - 0.35) * h * 0.45;
    const by = y + rand() * 30;
    return `M${r1(x)},${r1(by)} Q${r1(x + lean * 0.3)},${r1(by - h * 0.6)} ${r1(x + lean)},${r1(by - h)}`;
  }).join(' ');
}

/** Fine horizontal hatching for the water, like an engraving. */
function waterLines(seed: number, y0: number, y1: number) {
  const rand = rng(seed);
  const lines: string[] = [];
  for (let y = y0; y < y1; y += 9 + (y - y0) * 0.035) {
    let x = -20 + rand() * 60;
    while (x < W) {
      const len = 30 + rand() * 140 * (1 + (y - y0) / 260);
      lines.push(`M${r1(x)},${r1(y)} h${r1(len)}`);
      x += len + 18 + rand() * 70;
    }
  }
  return lines.join(' ');
}

// ---- The fixed geometry ---------------------------------------------------------------

const lakeTop = 790;
const farRange = ridge(11, 640, 46, { floor: lakeTop });
const farRange2 = ridge(23, 690, 34, { floor: lakeTop, lift: x => (x > 560 ? 0 : 20 * Math.sin(x / 300)) });
const crag = ridge(37, 720, 40, {
  x0: 520, x1: W + 40, step: 10, floor: lakeTop + 4,
  lift: x => 230 * Math.exp(-(((x - 760) / 120) ** 2)) + 70 * Math.exp(-(((x - 900) / 90) ** 2)),
});
const craggy = (x: number) => 720 - 230 * Math.exp(-(((x - 760) / 120) ** 2)) - 70 * Math.exp(-(((x - 900) / 90) ** 2));
const midHills = ridge(41, 770, 22, { x0: -40, x1: 620, floor: lakeTop + 8, lift: x => 40 * Math.exp(-(((x - 180) / 160) ** 2)) });
const midTrees = pines(5, [40, 560], x => 770 - 40 * Math.exp(-(((x - 180) / 160) ** 2)) - 6, 46, 46);
const craggyTrees = pines(9, [610, 690], x => craggy(x) + 10, 9, 30);
const isle = 'M120,846 Q190,818 268,830 Q330,838 352,850 Q240,858 120,846 Z';
const isleTrees = pines(13, [150, 320], () => 840, 14, 40);
const water = waterLines(3, lakeTop + 14, 1010);
const shore = 'M-40,1250 L-40,1050 Q80,1010 210,1032 Q330,1050 420,1012 Q520,968 640,990 Q760,1010 860,960 Q930,930 1040,940 L1040,1250 Z';
const shoreLip = 'M-40,1050 Q80,1010 210,1032 Q330,1050 420,1012 Q520,968 640,990 Q760,1010 860,960 Q930,930 1040,940';
const grassBack = grass(17, -20, 1020, 1030, 70, 70);
const grassFront = grass(29, -20, 560, 1150, 60, 120) + ' ' + grass(31, 900, 1020, 1150, 16, 110);
const backHills = ridge(53, 752, 26, { x0: 440, x1: W + 40, floor: lakeTop + 6, lift: x => 30 * Math.exp(-(((x - 600) / 90) ** 2)) });
// Foreground rocks along the shore, with a pale rim where the light catches them.
const rocks = [
  'M-20,1100 C10,1050 70,1040 120,1060 C150,1072 170,1100 160,1130 L-20,1140 Z',
  'M150,1090 C170,1060 220,1052 250,1072 C266,1084 270,1104 262,1118 L150,1120 Z',
  'M470,1040 C500,1010 560,1004 600,1030 C620,1044 626,1066 616,1080 L470,1084 Z',
];
const rockRims = 'M0,1072 C30,1050 80,1046 118,1062 M168,1070 C190,1058 220,1056 246,1070 M490,1024 C520,1008 562,1008 594,1028';

// Castle: keep, towers and curtain wall on the crag top, crenellated.
function tower(x: number, top: number, w: number, bottom: number, merlon = 9) {
  let d = `M${x},${r1(bottom)} L${x},${r1(top)}`;
  for (let i = 0; i < Math.floor(w / merlon); i++) {
    const mx = x + i * merlon;
    d += i % 2 ? ` L${mx + merlon},${r1(top)}` : ` L${mx},${r1(top - 7)} L${mx + merlon},${r1(top - 7)} L${mx + merlon},${r1(top)}`;
  }
  return `${d} L${x + w},${r1(top)} L${x + w},${r1(bottom)} Z`;
}
const castleBase = craggy(760);
const castle = [
  tower(700, castleBase - 52, 120, castleBase + 30),
  tower(728, castleBase - 128, 36, castleBase - 40),
  tower(780, castleBase - 104, 28, castleBase - 40),
  `M690,${r1(castleBase - 30)} L690,${r1(castleBase - 84)} L704,${r1(castleBase - 110)} L718,${r1(castleBase - 84)} L718,${r1(castleBase - 30)} Z`,
  tower(836, castleBase - 20, 40, castleBase + 40),
].join(' ');
const windows = [
  [741, castleBase - 108], [750, castleBase - 108], [792, castleBase - 86], [712, castleBase - 30],
] as const;

// Standing stones: tall, rounded, leaning a little; hatched on their shadow side.
const stones = [
  { d: 'M690,1010 C684,930 690,860 716,836 C742,816 764,850 766,900 C770,950 768,990 762,1012 Z', hatch: 'M742,850 L760,846 M740,870 L764,866 M742,890 L766,886 M744,910 L766,906 M744,930 L767,926 M746,950 L767,946 M746,970 L766,966 M748,990 L765,986' },
  { d: 'M790,1000 C780,900 790,780 830,742 C866,712 900,760 902,840 C904,910 900,960 892,1004 Z', hatch: 'M868,760 L896,756 M866,784 L900,780 M868,808 L902,804 M870,832 L902,828 M870,856 L903,852 M872,880 L902,876 M872,904 L902,900 M874,928 L901,924 M874,952 L900,948 M876,976 L898,972' },
  { d: 'M600,1010 C598,966 604,930 620,918 C636,906 650,930 652,960 C654,986 652,1004 648,1014 Z', hatch: 'M634,926 L648,924 M634,944 L650,942 M636,962 L652,960 M636,980 L652,978 M638,998 L651,996' },
];

// The pine on the right edge: a crooked trunk and flat, layered foliage clouds.
const trunk = 'M992,1250 C974,1150 976,1070 958,990 C944,930 914,880 930,800 C942,746 970,690 962,600 C958,560 966,520 982,470 C990,452 1004,446 1016,450 C1010,520 1004,600 1012,700 C1020,820 1030,1000 1060,1250 Z';
const branches = 'M930,840 C890,820 850,812 812,820 M946,700 C910,676 870,668 830,676 M956,560 C930,536 900,524 872,526 M938,960 C910,950 880,948 860,956';
const foliage = [
  [820, 806, 70, 22], [880, 800, 64, 24], [940, 790, 70, 26],
  [836, 664, 64, 22], [894, 656, 70, 26], [954, 646, 62, 26],
  [878, 516, 56, 22], [930, 504, 66, 26], [980, 488, 52, 24],
  [862, 946, 48, 16], [920, 936, 56, 18],
] as const;
function clump(cx: number, cy: number, rx: number, ry: number, seed: number) {
  const rand = rng(seed);
  const n = 9;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const k = 0.82 + rand() * 0.3;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k * (Math.sin(a) > 0 ? 0.55 : 1)];
  });
  let d = `M${r1(pts[0][0])},${r1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[(i + 1) % n];
    const [x0, y0] = pts[i];
    d += ` Q${r1((x0 + x1) / 2 + (rand() - 0.5) * 18)},${r1((y0 + y1) / 2 - 10)} ${r1(x1)},${r1(y1)}`;
  }
  return d + ' Z';
}
const foliagePaths = foliage.map(([x, y, rx, ry], i) => clump(x, y, rx * 1.15, ry * 1.7, 100 + i)).join(' ');
const needles = foliage.map(([x, y, rx], i) => {
  const rand = rng(200 + i);
  return Array.from({ length: 10 }, () => {
    const nx = x - rx * 0.8 + rand() * rx * 1.6;
    const ny = y + 4 + rand() * 6;
    return `M${r1(nx)},${r1(ny)} l${r1(-4 + rand() * 8)},${r1(6 + rand() * 6)}`;
  }).join(' ');
}).join(' ');

const sun = { cx: 360, cy: 470, r: 74 };
const reflection = Array.from({ length: 16 }, (_, i) => {
  const y = lakeTop + 16 + i * 13;
  const w = 70 - i * 3.4 + (i % 3) * 6;
  return `M${r1(sun.cx - w / 2 + ((i * 37) % 11) - 5)},${y} h${r1(w)}`;
}).join(' ');

// ---- Component ------------------------------------------------------------------------

function useLayer(x: MotionValue<number>, y: MotionValue<number>, depth: number) {
  return {
    x: useTransform(x, v => v * depth),
    y: useTransform(y, v => v * depth),
  };
}

export default function AlbionScene({ interactive = true }: { interactive?: boolean }) {
  const reduced = useReducedMotion();
  // Draw exactly what the server drew until hydration finishes, then start moving.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const still = !interactive || !hydrated || reduced;

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const x = useSpring(px, { stiffness: 50, damping: 18, mass: 0.7 });
  const y = useSpring(py, { stiffness: 50, damping: 18, mass: 0.7 });
  const { scrollY } = useScroll();
  const sink = useTransform(scrollY, [0, 700], [0, 1]);
  const sky = useLayer(x, y, -0.15);
  const far = useLayer(x, y, 0.15);
  const mid = useLayer(x, y, 0.45);
  const near = useLayer(x, y, 0.9);
  const front = useLayer(x, y, 1.5);
  const sunY = useTransform(sink, v => v * 40);
  const frontY = useTransform([front.y, sink] as MotionValue<number>[], ([a, s]: number[]) => a - s * 30);

  useEffect(() => {
    if (still) return;
    const move = (event: PointerEvent) => {
      px.set((event.clientX / window.innerWidth - 0.5) * 22);
      py.set((event.clientY / window.innerHeight - 0.5) * 12);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [still, px, py]);

  const s = (v: { x: MotionValue<number>; y: MotionValue<number> }) => (still ? undefined : v);

  return (
    <svg className="albion-scene" data-still={still || undefined} viewBox={`0 0 ${W} ${H}`} role="presentation" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="scene-arch">
          <path d={`M0,${H} L0,430 A500,430 0 0 1 ${W},430 L${W},${H} Z`} />
        </clipPath>
        <linearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dcebee" />
          <stop offset=".55" stopColor="#eef0ea" />
          <stop offset="1" stopColor="#f6f3ec" />
        </linearGradient>
        <radialGradient id="scene-sun-glow">
          <stop offset="0" stopColor="#f3e7c4" stopOpacity=".95" />
          <stop offset=".45" stopColor="#efe4c6" stopOpacity=".45" />
          <stop offset="1" stopColor="#efe4c6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="scene-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9dfe2" />
          <stop offset=".6" stopColor="#8fb3bf" />
          <stop offset="1" stopColor="#3f6e83" />
        </linearGradient>
        <linearGradient id="scene-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a9c8d1" />
          <stop offset="1" stopColor="#cfe1e3" />
        </linearGradient>
        <linearGradient id="scene-far2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fa6b6" />
          <stop offset="1" stopColor="#b6d0d6" />
        </linearGradient>
        <linearGradient id="scene-crag" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#36627a" />
          <stop offset="1" stopColor="#7ea2b0" />
        </linearGradient>
        <linearGradient id="scene-mist" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#f6f3ec" stopOpacity="0" />
          <stop offset=".5" stopColor="#f6f3ec" stopOpacity=".85" />
          <stop offset="1" stopColor="#f6f3ec" stopOpacity="0" />
        </linearGradient>
        <pattern id="scene-hatch-light" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-20)">
          <line x1="0" y1="0" x2="0" y2="9" stroke="#a4d9e5" strokeWidth="1" strokeOpacity=".16" />
        </pattern>
        <pattern id="scene-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
          <line x1="0" y1="0" x2="0" y2="7" stroke="#052d46" strokeWidth="1.1" strokeOpacity=".22" />
        </pattern>
      </defs>

      <g clipPath="url(#scene-arch)">
        <rect width={W} height={H} fill="url(#scene-sky)" />

        <motion.g style={s(sky)}>
          <motion.g style={still ? undefined : { y: sunY }}>
            <circle cx={sun.cx} cy={sun.cy} r={sun.r * 2.6} fill="url(#scene-sun-glow)" className="scene-glow" />
            <circle cx={sun.cx} cy={sun.cy} r={sun.r} fill="#dcc99a" />
            <circle cx={sun.cx} cy={sun.cy} r={sun.r} fill="url(#scene-hatch)" opacity=".35" />
          </motion.g>
          <g className="scene-clouds" fill="none" strokeLinecap="round">
            <path d="M80,380 h220 M140,396 h160 M560,330 h260 M620,346 h180 M420,540 h170" stroke="#dccfa9" strokeWidth="6" opacity=".7" />
            <path d="M40,560 h120 M700,470 h220 M760,486 h120" stroke="#c4dbe0" strokeWidth="5" opacity=".9" />
          </g>
          <g className="scene-birds" fill="none" stroke="#052d46" strokeWidth="2" strokeLinecap="round" opacity=".55">
            <path d="M0,0 q8,-7 15,0 q7,-7 15,0" />
            <path d="M34,-14 q6,-5 11,0 q5,-5 11,0" />
          </g>
        </motion.g>

        <motion.g style={s(far)}>
          <path d={farRange} fill="url(#scene-far)" />
          <path d={farRange} fill="url(#scene-hatch)" opacity=".35" />
          <path d={farRange2} fill="url(#scene-far2)" />
          <rect className="scene-mist scene-mist-a" x="-200" y="660" width="900" height="60" fill="url(#scene-mist)" />
        </motion.g>

        <motion.g style={s(mid)}>
          <path d={backHills} fill="#6f97a7" />
          <path d={crag} fill="url(#scene-crag)" />
          <path d={crag} fill="url(#scene-hatch)" opacity=".6" />
          <path d={castle} fill="#23506a" />
          <path d={castle} fill="url(#scene-hatch)" opacity=".5" />
          <g className="scene-lights" fill="#f0d68f">
            {windows.map(([wx, wy], i) => <rect key={i} x={wx} y={wy} width="4" height="7" rx="2" style={{ animationDelay: `${i * -1.3}s` }} />)}
          </g>
          <path d={craggyTrees} fill="#1d4760" />
          <path d={midHills} fill="#3d6c82" />
          <path d={midTrees} fill="#17405a" />
          <rect className="scene-mist scene-mist-b" x="300" y="752" width="900" height="44" fill="url(#scene-mist)" />
        </motion.g>

        <motion.g style={s(near)}>
          <rect x="-40" y={lakeTop} width={W + 80} height={H - lakeTop} fill="url(#scene-lake)" />
          <path className="scene-water" d={water} stroke="#f6f3ec" strokeWidth="1.6" strokeLinecap="round" opacity=".55" fill="none" />
          <path className="scene-glint" d={reflection} stroke="#f1e2b4" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d={isle} fill="#1d4760" />
          <path d={isleTrees} fill="#0f3a54" />
          {stones.map((st, i) => (
            <g key={i} transform="translate(-90 0)">
              <path d={st.d} fill={i === 1 ? '#0d3953' : '#164660'} />
              <path d={st.hatch} stroke="#a4d9e5" strokeWidth="1.4" strokeLinecap="round" opacity=".55" />
            </g>
          ))}
        </motion.g>

        <motion.g style={still ? undefined : { x: front.x, y: frontY }}>
          <path d={shore} fill="#052d46" />
          <path d={shore} fill="url(#scene-hatch-light)" />
          {rocks.map((d, i) => <path key={i} d={d} fill="#0b3a55" />)}
          <path d={rockRims} stroke="#a4d9e5" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity=".5" />
          <path d={shoreLip} stroke="#a4d9e5" strokeWidth="2" fill="none" opacity=".35" />
          <g className="scene-grass scene-grass-back" stroke="#2f5d73" strokeWidth="2" strokeLinecap="round" fill="none">
            <path d={grassBack} />
          </g>
          <g transform="translate(-56 0)">
          <path d={trunk} fill="#052d46" />
          <path d={branches} stroke="#052d46" strokeWidth="9" strokeLinecap="round" fill="none" />
          <g className="scene-pine">
            <path d={foliagePaths} fill="#0b3550" />
            <path d={foliagePaths} fill="url(#scene-hatch)" opacity=".8" />
            <path d={needles} stroke="#a4d9e5" strokeWidth="1.2" strokeLinecap="round" opacity=".45" />
          </g>
          </g>
          <g className="scene-grass scene-grass-front" stroke="#dcd3bc" strokeWidth="2.6" strokeLinecap="round" fill="none">
            <path d={grassFront} />
          </g>
        </motion.g>
      </g>

      {/* The arched window: a double rule, as on an illuminated page. */}
      <path d={`M2,${H} L2,430 A498,428 0 0 1 ${W - 2},430 L${W - 2},${H}`} fill="none" stroke="#052d46" strokeWidth="3" />
      <path d={`M16,${H} L16,436 A484,414 0 0 1 ${W - 16},436 L${W - 16},${H}`} fill="none" stroke="#052d46" strokeWidth="1" opacity=".45" />
    </svg>
  );
}
