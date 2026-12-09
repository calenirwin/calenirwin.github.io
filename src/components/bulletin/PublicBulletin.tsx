// The public slice of the Bulletin at /bulletin/: read-only, no tldraw, just the
// items Cale marked public on a surface you can drag and zoom.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { loadPublic } from './api';
import { MessageCard, NoteCard } from './cards';
import type { PublicItem } from './model';

type State = { kind: 'loading' } | { kind: 'ready'; items: PublicItem[] } | { kind: 'error' };

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2.5;

export default function PublicBulletin() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  useEffect(() => {
    loadPublic()
      .then(r => setState({ kind: 'ready', items: r.items }))
      .catch(() => setState({ kind: 'error' }));
  }, []);

  if (state.kind === 'loading') return <div className="bulletin-public-message" aria-busy="true" />;
  if (state.kind === 'error') {
    return (
      <div className="bulletin-public-message bulletin-resting">
        <p className="bulletin-empty-title">Pinned up soon.</p>
        <p>Notes, lines worth keeping and images from Calen's board will appear here.</p>
        <p><a href="/projects/">Back to projects</a></p>
      </div>
    );
  }
  if (!state.items.length) {
    return (
      <div className="bulletin-public-message">
        <p className="bulletin-empty-title">Nothing shared yet.</p>
        <p>Notes and images appear here when Calen makes them public.</p>
      </div>
    );
  }
  return <Surface items={state.items} />;
}

function Surface({ items }: { items: PublicItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);

  const fit = (animated: boolean) => {
    const el = ref.current;
    if (!el) return;
    const minX = Math.min(...items.map(i => i.x));
    const minY = Math.min(...items.map(i => i.y));
    const maxX = Math.max(...items.map(i => i.x + i.w));
    const maxY = Math.max(...items.map(i => i.y + i.h));
    const pad = 64;
    const { width, height } = el.getBoundingClientRect();
    const z = Math.min(1, (width - pad * 2) / (maxX - minX), (height - pad * 2 - 64) / (maxY - minY));
    const next = {
      scale: Math.max(MIN_ZOOM, z),
      x: width / 2 - ((minX + maxX) / 2) * Math.max(MIN_ZOOM, z),
      y: (height + 64) / 2 - ((minY + maxY) / 2) * Math.max(MIN_ZOOM, z),
    };
    const opts = animated && !reduced ? { type: 'spring' as const, stiffness: 120, damping: 22 } : { duration: 0 };
    animate(x, next.x, opts);
    animate(y, next.y, opts);
    animate(scale, next.scale, opts);
  };

  useLayoutEffect(() => fit(false), []);

  // Drag to pan, wheel or pinch (ctrl+wheel) to zoom toward the pointer.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let drag: { id: number; sx: number; sy: number; ox: number; oy: number } | null = null;
    const down = (e: PointerEvent) => {
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: x.get(), oy: y.get() };
      el.setPointerCapture(e.pointerId);
      el.dataset.dragging = '';
    };
    const move = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      x.set(drag.ox + e.clientX - drag.sx);
      y.set(drag.oy + e.clientY - drag.sy);
    };
    const up = () => {
      drag = null;
      delete el.dataset.dragging;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 40 && e.deltaX === 0) {
        const rect = el.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const z = scale.get();
        const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z * Math.exp(-e.deltaY * 0.0022)));
        x.set(px - ((px - x.get()) * next) / z);
        y.set(py - ((py - y.get()) * next) / z);
        scale.set(next);
      } else {
        x.set(x.get() - e.deltaX);
        y.set(y.get() - e.deltaY);
      }
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [x, y, scale]);

  return (
    <div ref={ref} className="bulletin-public-surface" aria-label="Public bulletin. Drag to move, scroll to zoom.">
      <motion.div className="bulletin-public-plane" style={{ x, y, scale }}>
        {items.map((item, i) => (
          <motion.div
            key={item.id}
            className="bulletin-public-item"
            style={{ left: item.x, top: item.y, width: item.w, height: item.h, rotate: item.rotation * (180 / Math.PI) }}
            initial={reduced ? false : { opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: Math.min(i * 0.06, 0.9), duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <Item item={item} />
          </motion.div>
        ))}
      </motion.div>
      <button className="bulletin-pill bulletin-public-fit" onClick={() => fit(true)}>Fit to view</button>
    </div>
  );
}

function Item({ item }: { item: PublicItem }) {
  if (item.kind === 'note') return <NoteCard title={item.title ?? ''} body={item.text ?? ''} tone={item.tone} />;
  if (item.kind === 'message') return <MessageCard text={item.text ?? ''} tone={item.tone} />;
  return (
    <figure className="bulletin-photo">
      <img src={item.src} alt={item.caption ?? ''} loading="lazy" decoding="async" draggable={false} />
      {item.caption && <figcaption className="bulletin-photo-caption">{item.caption}</figcaption>}
    </figure>
  );
}
