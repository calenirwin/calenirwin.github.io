import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { HEIGHT, KIND_LABEL, WIDTH, edgePath, neighbours, radius, type Edge, type Placed } from '@/lib/breadcrumbs';

interface Props {
  nodes: Placed[];
  edges: Edge[];
  selected: string | null;
  owned?: Set<string>;
  live: boolean; // false until hydration, so the first render matches the server
  onSelect: (id: string | null) => void;
  onMove?: (id: string, x: number, y: number) => void;
  label: string;
}

// The interest graph: an SVG that renders complete on the server, then becomes
// draggable, focusable and gently alive once hydrated.
export default function Graph({ nodes, edges, selected, owned, live, onSelect, onMove, label }: Props) {
  const reduced = useReducedMotion();
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; moved: boolean } | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const byId = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);
  const focus = hovered ?? selected;
  const near = useMemo(() => (focus ? new Set([focus, ...neighbours(edges, focus)]) : null), [focus, edges]);

  // Lean the camera toward the selected crumb.
  const sel = selected ? byId.get(selected) : undefined;
  const camera = sel && live && !reduced
    ? { x: (WIDTH / 2 - sel.x) * 0.25, y: (HEIGHT / 2 - sel.y) * 0.25, scale: 1.04 }
    : { x: 0, y: 0, scale: 1 };

  const toSvg = (e: PointerEvent) => {
    const pt = svg.current!.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: (p.x - WIDTH / 2 - camera.x) / camera.scale + WIDTH / 2, y: (p.y - HEIGHT / 2 - camera.y) / camera.scale + HEIGHT / 2 };
  };
  const down = (id: string) => (e: PointerEvent) => {
    if (!live) return;
    drag.current = { id, moved: false };
    // Touch scrolls the stage; only mouse and pen drag crumbs around.
    if (e.pointerType !== 'touch') (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag.current || !onMove || e.pointerType === 'touch') return;
    const p = toSvg(e);
    drag.current.moved = true;
    onMove(drag.current.id, Math.max(20, Math.min(WIDTH - 20, p.x)), Math.max(20, Math.min(HEIGHT - 20, p.y)));
  };
  const up = (id: string) => () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) onSelect(selected === id ? null : id);
  };
  const key = (id: string) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(selected === id ? null : id); }
    if (e.key === 'Escape') onSelect(null);
  };

  return (
    <svg ref={svg} className="bc-graph" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="group" aria-label={label} onPointerMove={move} onPointerCancel={() => (drag.current = null)} onPointerLeave={() => setHovered(null)} onClick={e => { if (e.target === svg.current) onSelect(null); }}>
      <defs>
        <radialGradient id="bc-glow"><stop offset="0%" stopColor="var(--mist)" stopOpacity=".9" /><stop offset="100%" stopColor="var(--mist)" stopOpacity="0" /></radialGradient>
      </defs>
      <motion.g initial={false} animate={camera} transition={{ type: 'spring', stiffness: 70, damping: 18 }} style={{ originX: '50%', originY: '50%' }}>
        <g className="bc-edges">
          {edges.map(([a, b, rel], i) => {
            const from = byId.get(a), to = byId.get(b);
            if (!from || !to) return null;
            const lit = !!near && near.has(a) && near.has(b) && (a === focus || b === focus);
            const d = edgePath(from, to);
            return (
              <g key={`${a}-${b}-${i}`} className="bc-edge" data-lit={lit || undefined} data-dim={(near && !lit) || undefined}>
                <path d={d}><title>{`${from.label} ${rel} ${to.label}`}</title></path>
                {lit && <path className="bc-crumbs" d={a === focus ? edgePath(to, from) : d} />}
              </g>
            );
          })}
        </g>
        {nodes.map((n, i) => {
          const r = radius(n.kind);
          const active = n.id === selected;
          return (
            <g
              key={n.id}
              className="bc-node"
              data-kind={n.kind}
              data-active={active || undefined}
              data-dim={(near && !near.has(n.id)) || undefined}
              data-owned={owned?.has(n.id) || undefined}
              transform={`translate(${n.x} ${n.y})`}
              style={{ ['--i' as string]: i }}
              role="button"
              tabIndex={live ? 0 : -1}
              aria-pressed={live ? active : undefined}
              aria-label={`${n.label}, ${KIND_LABEL[n.kind]}`}
              onPointerDown={down(n.id)}
              onPointerUp={up(n.id)}
              onPointerEnter={() => live && setHovered(n.id)}
              onPointerLeave={() => live && setHovered(h => (h === n.id ? null : h))}
              onFocus={() => live && setHovered(n.id)}
              onBlur={() => live && setHovered(null)}
              onKeyDown={key(n.id)}
            >
              <g className="bc-float">
                {active && <circle className="bc-halo" r={r * 4} fill="url(#bc-glow)" />}
                <circle className="bc-hit" r={r + 14} />
                {n.kind === 'paper'
                  ? <rect className="bc-mark" x={-r} y={-r} width={r * 2} height={r * 2} rx={2} transform="rotate(45)" />
                  : <circle className="bc-mark" r={r} />}
                {n.kind === 'person' && <circle className="bc-core" r={2.5} />}
                <text className="bc-label" y={n.kind === 'topic' ? -r - 12 : r + 18} textAnchor="middle">{n.label}</text>
              </g>
            </g>
          );
        })}
      </motion.g>
    </svg>
  );
}
