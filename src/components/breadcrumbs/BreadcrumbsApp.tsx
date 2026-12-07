import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button } from '@/components/ui/button';
import Graph from './Graph';
import Plate from '@/components/world/Plate';
import Sigil from '@/components/world/Sigil';
import { crumbPlate, trailPlate } from '@/lib/world';
import { hasApi } from '../../lib/api';
import {
  KIND_LABEL, branch, byDay, feedsFor, layout, merge, timeline,
  type Item, type Placed, type Trail,
} from '@/lib/breadcrumbs';

interface Props {
  trail: Trail;
  placed: Placed[];
  items: Item[];
  snapshotAt: string | null;
}

type Mine = Pick<Trail, 'nodes' | 'edges'>;
const STORE = 'breadcrumbs:trail';
const empty: Mine = { nodes: [], edges: [] };
const loadMine = (): Mine => {
  try { const v = JSON.parse(localStorage.getItem(STORE) ?? ''); return Array.isArray(v?.nodes) && Array.isArray(v?.edges) ? v : empty; } catch { return empty; }
};
const time = (iso: string) => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

// One island for a whole trail: graph, crumb details, feed, and your own trail.
// Server-rendered complete (graph and snapshot feed); everything else is enhancement.
export default function BreadcrumbsApp({ trail, placed, items: snapshot, snapshotAt }: Props) {
  const reduced = useReducedMotion();
  const [live, setLive] = useState(false);
  const [view, setView] = useState<'theirs' | 'mine'>('theirs');
  const [selected, setSelected] = useState<string | null>(null);
  const [positions, setPositions] = useState<Placed[]>(placed);
  const [mine, setMine] = useState<Mine>(empty);
  const [minePlaced, setMinePlaced] = useState<Placed[]>([]);
  const [items, setItems] = useState<Item[]>(snapshot);
  const [fresh, setFresh] = useState<string | null>(null);
  const [allItems, setAllItems] = useState<Item[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const stage = useRef<HTMLElement>(null);

  // Hydrate: local trail, deep link to a crumb, then ask the Worker for fresh items.
  useEffect(() => {
    setLive(true);
    setMine(loadMine());
    const s = stage.current;
    if (s && s.scrollWidth > s.clientWidth) s.scrollLeft = (s.scrollWidth - s.clientWidth) / 2;
    const fromHash = new URLSearchParams(location.hash.slice(1)).get('crumb');
    if (fromHash && placed.some(n => n.id === fromHash)) setSelected(fromHash);
    const ids = placed.filter(n => n.feed).map(n => n.id);
    if (ids.length) fetchFeed(ids).then(r => { if (r) { setItems(r.items); setFresh(r.fetchedAt); } });
  }, [placed]);

  useEffect(() => {
    if (!live) return;
    const url = new URL(location.href);
    url.hash = selected && view === 'theirs' ? `crumb=${selected}` : '';
    history.replaceState(history.state, '', url.hash ? url : url.pathname + url.search);
  }, [selected, view, live]);

  const saveMine = useCallback((next: Mine) => {
    setMine(next);
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* private mode: keep it in memory */ }
  }, []);

  // Your trail is laid out in the browser; keep existing positions stable as it grows.
  useEffect(() => {
    if (!live) return;
    setMinePlaced(prev => {
      const old = new Map(prev.map(n => [n.id, n]));
      if (mine.nodes.length && mine.nodes.every(n => old.has(n.id))) return mine.nodes.map(n => ({ ...n, x: old.get(n.id)!.x, y: old.get(n.id)!.y }));
      return layout(mine);
    });
  }, [mine, live]);

  // Items for your own trail come from every trail's snapshot, then the Worker.
  useEffect(() => {
    if (view !== 'mine' || allItems) return;
    fetch('/breadcrumbs/items.json').then(r => (r.ok ? r.json() : { items: [] })).then(d => setAllItems(d.items ?? [])).catch(() => setAllItems([]));
  }, [view, allItems]);
  useEffect(() => {
    if (view !== 'mine' || !mine.nodes.length) return;
    const ids = mine.nodes.filter(n => n.feed).map(n => n.id);
    fetchFeed(ids).then(r => r && setAllItems(prev => [...r.items, ...(prev ?? [])]));
  }, [view, mine.nodes.length]);

  const showing: Mine & { nodes: Placed[] } = view === 'mine' ? { nodes: minePlaced, edges: mine.edges } : { nodes: positions, edges: trail.edges };
  const byId = useMemo(() => new Map(showing.nodes.map(n => [n.id, n])), [showing.nodes]);
  const crumb = selected ? byId.get(selected) ?? null : null;
  const plate = crumb ? crumbPlate(showing, crumb.id) : view === 'theirs' ? trailPlate(trail.handle) : null;
  const owned = useMemo(() => new Set(mine.nodes.map(n => n.id)), [mine]);
  const pool = view === 'mine' ? allItems ?? [] : items;
  const feed = useMemo(() => timeline(pool, feedsFor(showing, crumb?.id ?? null)), [pool, showing, crumb]);
  const days = useMemo(() => byDay(feed), [feed]);

  const select = (id: string | null) => { setSelected(id); setNote(null); };
  const switchView = (v: 'theirs' | 'mine') => { setView(v); setSelected(null); setNote(null); };
  const move = (id: string, x: number, y: number) =>
    (view === 'mine' ? setMinePlaced : setPositions)(ns => ns.map(n => (n.id === id ? { ...n, x, y } : n)));

  const take = (id: string) => {
    const part = branch(trail, id);
    const next = merge(mine, part);
    const added = next.nodes.length - mine.nodes.length;
    saveMine(next);
    setNote(added ? `${added} crumb${added === 1 ? '' : 's'} added to your trail.` : 'Already in your trail.');
  };
  const drop = (id: string) => {
    saveMine({ nodes: mine.nodes.filter(n => n.id !== id), edges: mine.edges.filter(([a, b]) => a !== id && b !== id) });
    setSelected(null);
  };
  const copy = async () => {
    const json = JSON.stringify({ handle: 'your-handle', name: 'Your name', nodes: mine.nodes, edges: mine.edges }, null, 2);
    try { await navigator.clipboard.writeText(json); setNote('Copied as JSON, in the same shape as a trail file.'); } catch { setNote('Copying is blocked in this browser.'); }
  };

  const relations = crumb
    ? showing.edges.filter(([a, b]) => a === crumb.id || b === crumb.id).map(([a, b, rel]) => ({ rel, out: a === crumb.id, other: byId.get(a === crumb.id ? b : a) }))
    : [];
  const status = view === 'mine' ? null : fresh ? `Live · ${time(fresh)}` : snapshotAt && items.length ? `Snapshot · ${time(snapshotAt)}` : null;
  const fade = reduced ? {} : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -6 }, transition: { duration: 0.28, ease: [0.2, 0.8, 0.2, 1] as const } };

  return (
    <div className="bc-app" data-live={live || undefined}>
      <div className="bc-switch" role="tablist" aria-label="Whose trail">
        <button role="tab" aria-selected={view === 'theirs'} onClick={() => switchView('theirs')}>
          {view === 'theirs' && <motion.span layoutId="bc-tab" className="bc-tab" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
          <span>{trail.name}</span>
        </button>
        <button role="tab" aria-selected={view === 'mine'} onClick={() => switchView('mine')} disabled={!live}>
          {view === 'mine' && <motion.span layoutId="bc-tab" className="bc-tab" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
          <span>Your trail{live && mine.nodes.length ? ` · ${mine.nodes.length}` : ''}</span>
        </button>
      </div>

      <div className="bc-layout">
        <section ref={stage} className="bc-stage" aria-label="Interest graph">
          {view === 'mine' && !mine.nodes.length ? (
            <div className="bc-empty-trail">
              <p className="bc-serif">Your trail is empty.</p>
              <p>Walk someone's graph, pick a crumb, and take the branch. It stays in this browser; nothing is posted.</p>
              <Button variant="outline" size="sm" onClick={() => switchView('theirs')}>Back to {trail.name}</Button>
            </div>
          ) : (
            <Graph
              key={view}
              nodes={showing.nodes}
              edges={showing.edges}
              selected={selected}
              owned={view === 'theirs' ? owned : undefined}
              live={live}
              onSelect={select}
              onMove={move}
              label={view === 'mine' ? 'Your trail' : `${trail.name}'s trail`}
            />
          )}
          <p className="bc-legend" aria-hidden="true">
            <span data-kind="topic">Topic</span><span data-kind="person">Person</span><span data-kind="source">Publication</span><span data-kind="paper">Research</span>
            {live && <span className="bc-hint">Drag to rearrange · click to follow</span>}
          </p>
        </section>

        <aside className="bc-side">
          <div className="bc-detail" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              {crumb ? (
                <motion.div key={crumb.id} {...fade}>
                  {plate && <Plate plate={plate} sigil={crumb.kind === 'person' ? crumb.id : undefined} className="bc-plate" />}
                  {!plate && crumb.kind === 'person' && <Sigil id={crumb.id} className="world-sigil bc-sigil" />}
                  <p className="eyebrow">{KIND_LABEL[crumb.kind]}</p>
                  <h2 className="bc-title">{crumb.label}</h2>
                  {crumb.note && <p className="bc-note">{crumb.note}</p>}
                  {relations.length > 0 && (
                    <ul className="bc-relations">
                      {relations.map(({ rel, out, other }) => other && (
                        <li key={rel + other.id}>
                          {out ? <><span>{rel}</span> <button onClick={() => select(other.id)}>{other.label}</button></>
                            : <><button onClick={() => select(other.id)}>{other.label}</button> <span>{rel}</span></>}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="bc-actions">
                    {view === 'theirs'
                      ? <Button size="sm" onClick={() => take(crumb.id)}>{owned.has(crumb.id) ? 'Take the rest of this branch' : 'Take this branch'}</Button>
                      : <Button size="sm" variant="outline" onClick={() => drop(crumb.id)}>Remove from your trail</Button>}
                    {crumb.url && <a className="bc-visit" href={crumb.url} target="_blank" rel="noopener noreferrer">Visit ↗</a>}
                  </div>
                </motion.div>
              ) : (
                <motion.div key={`intro-${view}`} {...fade}>
                  {plate && <Plate plate={plate} eager className="bc-plate" />}
                  <p className="eyebrow">{view === 'mine' ? 'Kept in this browser' : trail.sample ? 'Sample trail' : 'Trail'}</p>
                  <h2 className="bc-title">{view === 'mine' ? 'Your trail' : trail.name}</h2>
                  <p className="bc-note">{view === 'mine' ? 'Branches you take from other trails gather here, with their feeds.' : trail.blurb}</p>
                  {view === 'mine' && mine.nodes.length > 0 && (
                    <div className="bc-actions">
                      <Button size="sm" variant="outline" onClick={copy}>Copy as JSON</Button>
                      <Button size="sm" variant="ghost" onClick={() => { saveMine(empty); setNote(null); }}>Clear</Button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
            {note && <p className="bc-toast" role="status">{note}</p>}
          </div>

          <section className="bc-feed" aria-label="Feed">
            <header className="bc-feed-head">
              <h2>{crumb ? <>From <em>{crumb.label}</em></> : 'Feed'}</h2>
              {crumb && <button className="bc-clear" onClick={() => select(null)}>Show everything</button>}
              {status && <span className="bc-status">{status}</span>}
            </header>
            {days.length === 0 ? (
              <p className="empty">{view === 'mine' && allItems === null ? 'Gathering…' : 'Nothing here yet. Feeds fill in when the site is built or the API is live.'}</p>
            ) : (
              <ol className="bc-days">
                {days.map(([day, list]) => (
                  <li key={day}>
                    <p className="bc-day">{day}</p>
                    <ol className="bc-items">
                      <AnimatePresence initial={false} mode="popLayout">
                        {list.map(item => (
                          <motion.li key={item.url} layout={!reduced} {...fade}>
                            <button className="bc-source" onClick={() => live && select(item.source)} tabIndex={live ? 0 : -1}>{byId.get(item.source)?.label ?? item.source}</button>
                            <a className="bc-item" href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
                            {item.summary && <p className="bc-summary">{item.summary}</p>}
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ol>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

async function fetchFeed(ids: string[]): Promise<{ items: Item[]; fetchedAt: string } | null> {
  if (!hasApi) return null;
  try {
    const r = await fetch(`/api/breadcrumbs/feed?ids=${encodeURIComponent(ids.join(','))}`, { headers: { accept: 'application/json' } });
    if (!r.ok || !r.headers.get('content-type')?.includes('json')) return null;
    const d = await r.json();
    return Array.isArray(d.items) && d.items.length ? d : null;
  } catch { return null; }
}

