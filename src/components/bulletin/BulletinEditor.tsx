// The private, editable Bulletin at /bulletin/me/. tldraw does pan, zoom,
// selection, undo, touch and image drops; this file adds the quiet chrome,
// loading and saving through the API Worker, and the daily message.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Globe2,
  Hand,
  ImagePlus,
  Lock,
  Maximize,
  MousePointer2,
  Quote,
  StickyNote,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  Box,
  Tldraw,
  createShapeId,
  getSnapshot,
  loadSnapshot,
  useValue,
  type Editor,
  type TLShape,
  type TLShapeId,
} from 'tldraw';
import 'tldraw/tldraw.css';
import { getAssetUrlsByImport } from '@tldraw/assets/imports.vite';
import { assetStore, BulletinApiError, loadDocument, saveDocument } from './api';
import { localDay, messageForDay, publicItemsFrom, TONES, type ShapeLike, type Tone } from './model';
import { shapeUtils, type MessageShape } from './shapes';

type Status = 'loading' | 'saved' | 'saving' | 'unsaved' | 'offline' | 'conflict' | 'signed-out' | 'error' | 'unavailable';

const BACKUP_KEY = 'bulletin:backup';
const CAMERA_KEY = 'bulletin:camera';
const TODAY_KEY = 'bulletin:today-dismissed';
const SAVE_DELAY = 900;
// Fonts and icons ship with the site instead of loading from tldraw's CDN.
const assetUrls = getAssetUrlsByImport();
const licenseKey = import.meta.env.PUBLIC_TLDRAW_LICENSE_KEY as string | undefined;

const STATUS_LABEL: Record<Status, string> = {
  loading: 'Opening',
  saved: 'Saved',
  saving: 'Saving',
  unsaved: 'Unsaved',
  offline: 'Offline, kept on this device',
  conflict: 'Changed elsewhere',
  'signed-out': 'Signed out',
  error: 'Could not save',
  unavailable: 'Not open yet',
};

// tldraw hides its editor on production hosts after a few seconds without a licence.
const isLocalHost = () => ['localhost', '127.0.0.1'].includes(location.hostname);

export default function BulletinEditor() {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [status, setStatus] = useState<Status>('loading');

  if (!licenseKey && !isLocalHost()) return <NotOpenYet />;

  return (
    <div className="bulletin-app" data-status={status}>
      <Tldraw
        hideUi
        shapeUtils={shapeUtils}
        assets={assetStore}
        assetUrls={assetUrls}
        licenseKey={licenseKey}
        options={{ maxPages: 1 }}
        onMount={setEditor}
      />
      {editor && <Persistence editor={editor} onStatus={setStatus} />}
      {editor && status !== 'loading' && status !== 'unavailable' && <Chrome editor={editor} status={status} />}
      {status === 'unavailable' && <NotOpenYet />}
      <AnimatePresence>{status === 'loading' && <Veil />}</AnimatePresence>
    </div>
  );
}

/** Shown where the board's API or editor licence is not set up yet (e.g. on GitHub Pages). */
function NotOpenYet() {
  return (
    <div className="bulletin-public-message bulletin-resting">
      <p className="bulletin-empty-title">Not open yet.</p>
      <p>The private board switches on once its storage and sign-in are set up.</p>
      <p><a href="/bulletin/">See the public view</a> or <a href="/projects/">back to projects</a>.</p>
    </div>
  );
}

function Veil() {
  return (
    <motion.div className="bulletin-veil" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.5 } }}>
      <span>Bulletin</span>
    </motion.div>
  );
}

/** Loads the document once, then saves user changes with a short debounce. */
function Persistence({ editor, onStatus }: { editor: Editor; onStatus: (s: Status) => void }) {
  useEffect(() => {
    let revision = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let saving = false;
    let pending = false;
    let stopped = false;
    let blocked = false;

    const backup = () => {
      try {
        localStorage.setItem(BACKUP_KEY, JSON.stringify({ revision, document: getSnapshot(editor.store).document }));
      } catch {
        /* storage full or disabled: the server copy is the source of truth */
      }
    };
    const rememberCamera = () => {
      try {
        localStorage.setItem(CAMERA_KEY, JSON.stringify(editor.getCamera()));
      } catch {
        /* ignore */
      }
    };

    const save = async () => {
      if (blocked || stopped) return;
      if (saving) {
        pending = true;
        return;
      }
      saving = true;
      pending = false;
      onStatus('saving');
      try {
        const document = getSnapshot(editor.store).document;
        const items = publicItemsFrom(
          editor.getCurrentPageShapes() as unknown as ShapeLike[],
          editor.getAssets() as unknown as { id: string; props: { src?: string | null } }[],
        );
        const result = await saveDocument(document, items, revision);
        revision = result.revision;
        backup();
        onStatus(pending ? 'unsaved' : 'saved');
      } catch (error) {
        if (error instanceof BulletinApiError && error.status === 409) {
          blocked = true;
          onStatus('conflict');
        } else if (error instanceof BulletinApiError && error.status === 401) {
          blocked = true;
          onStatus('signed-out');
        } else if (error instanceof BulletinApiError) {
          onStatus('error');
        } else {
          onStatus('offline');
          timer = setTimeout(save, 8000);
        }
      } finally {
        saving = false;
        if (pending && !blocked) schedule();
      }
    };

    const schedule = () => {
      clearTimeout(timer);
      onStatus('unsaved');
      backup();
      timer = setTimeout(save, SAVE_DELAY);
    };

    const restoreCamera = () => {
      try {
        const camera = JSON.parse(localStorage.getItem(CAMERA_KEY) ?? 'null');
        if (camera && Number.isFinite(camera.x) && Number.isFinite(camera.z)) {
          editor.setCamera(camera);
          return;
        }
      } catch {
        /* ignore */
      }
      if (editor.getCurrentPageShapeIds().size) editor.zoomToFit();
    };

    let unlisten = () => {};
    (async () => {
      editor.updateInstanceState({ isReadonly: true });
      try {
        const doc = await loadDocument();
        revision = doc.revision;
        if (doc.snapshot) loadSnapshot(editor.store, { document: doc.snapshot as never });
        onStatus('saved');
      } catch (error) {
        if (error instanceof BulletinApiError && error.status === 401) {
          onStatus('signed-out');
          return;
        }
        // No API on this host (GitHub Pages serves its 404 page): nothing to sync with.
        if (error instanceof BulletinApiError && (error.status === 404 || typeof error.body === 'string')) {
          onStatus('unavailable');
          return;
        }
        // No connection: keep working from this device's last copy.
        const local = JSON.parse(localStorage.getItem(BACKUP_KEY) ?? 'null');
        if (local?.document) {
          revision = local.revision ?? 0;
          loadSnapshot(editor.store, { document: local.document });
        }
        onStatus(error instanceof BulletinApiError ? 'error' : 'offline');
      }
      if (stopped) return;
      editor.updateInstanceState({ isReadonly: false });
      restoreCamera();
      unlisten = editor.store.listen(schedule, { scope: 'document', source: 'user' });
    })();

    const beforeUnload = (e: BeforeUnloadEvent) => {
      rememberCamera();
      if (saving || pending || timer) {
        backup();
      }
      if (saving || pending) e.preventDefault();
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('pagehide', rememberCamera);
    return () => {
      stopped = true;
      clearTimeout(timer);
      unlisten();
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('pagehide', rememberCamera);
    };
  }, [editor, onStatus]);
  return null;
}

/**
 * Top-left of a free spot near the middle of the view, so new items never land
 * on old ones. If the spot is outside the view, the camera eases out to include it.
 */
function freeSpot(editor: Editor, w: number, h: number, animate = true) {
  const spot = findFreeSpot(editor, w, h);
  const view = editor.getViewportPageBounds();
  const box = new Box(spot.x, spot.y, w, h);
  if (!view.contains(box)) {
    editor.zoomToBounds(Box.Common([view, box]).expandBy(48), { animation: animate ? { duration: 280 } : undefined, inset: 0 });
  }
  return spot;
}

function findFreeSpot(editor: Editor, w: number, h: number) {
  const c = editor.getViewportPageBounds().center;
  const gap = 32;
  const taken = editor.getCurrentPageShapes().map(s => editor.getShapePageBounds(s)).filter(b => !!b);
  const hits = (x: number, y: number) =>
    taken.some(b => x < b.maxX + gap && x + w > b.minX - gap && y < b.maxY + gap && y + h > b.minY - gap);
  // Walk outward in rings around the centre and take the first clear cell.
  const stepX = w + gap;
  const stepY = h + gap;
  for (let ring = 0; ring < 8; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const x = c.x - w / 2 + dx * stepX;
        const y = c.y - h / 2 + dy * stepY;
        if (!hits(x, y)) return { x, y };
      }
    }
  }
  return { x: c.x - w / 2, y: c.y - h / 2 };
}

function addCard(editor: Editor, type: 'bulletin-note' | 'bulletin-message') {
  const id = createShapeId();
  const size = type === 'bulletin-note' ? { w: 280, h: 300 } : { w: 420, h: 220 };
  editor.markHistoryStoppingPoint(`add ${type}`);
  editor.createShape({ id, type, ...freeSpot(editor, size.w, size.h) });
  editor.select(id);
  editor.setEditingShape(id);
}

function Chrome({ editor, status }: { editor: Editor; status: Status }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();
  const tool = useValue('tool', () => editor.getCurrentToolId(), [editor]);
  const selected = useValue('selected', () => editor.getSelectedShapes(), [editor]);
  const editing = useValue('editing', () => editor.getEditingShapeId(), [editor]);
  const count = useValue('count', () => editor.getCurrentPageShapes().length, [editor]);
  const allPublic = selected.length > 0 && selected.every(s => s.meta.public === true);
  const toned = selected.filter(s => s.type === 'bulletin-note' || s.type === 'bulletin-message');

  const addImages = useCallback(
    (files: FileList | null) => {
      if (!files?.length) return;
      editor.markHistoryStoppingPoint('add images');
      // No camera animation here: tldraw checks the view as soon as the image lands.
      const spot = freeSpot(editor, 520, 400, false);
      editor.putExternalContent({ type: 'files', files: [...files], point: { x: spot.x + 260, y: spot.y + 200 } });
    },
    [editor],
  );

  const setVisibility = (value: boolean) => {
    editor.markHistoryStoppingPoint('visibility');
    editor.updateShapes(selected.map(s => ({ id: s.id, type: s.type, meta: { ...s.meta, public: value } })));
  };
  const setTone = (tone: Tone) => {
    editor.markHistoryStoppingPoint('tone');
    editor.updateShapes(toned.map(s => ({ id: s.id, type: s.type, props: { tone } }) as never));
  };

  // A few single-key shortcuts that work with the tldraw UI hidden.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (editor.getEditingShapeId() || target?.closest('input, textarea, [contenteditable]')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'n') addCard(editor, 'bulletin-note');
      else if (key === 'm') addCard(editor, 'bulletin-message');
      else if (key === 'i') fileInput.current?.click();
      else if (key === 'v') editor.setCurrentTool('select');
      else if (key === 'h') editor.setCurrentTool('hand');
      else if (key === '1' && e.shiftKey) editor.zoomToFit({ animation: { duration: 300 } });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editor]);

  const spring = reduced ? { duration: 0 } : { type: 'spring' as const, stiffness: 380, damping: 32 };

  return (
    <>
      <motion.header className="bulletin-topbar" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
        <a href="/" className="bulletin-wordmark">Bulletin</a>
        <span className="bulletin-status" data-status={status} role="status" aria-live="polite">
          <span className="bulletin-status-dot" />
          {STATUS_LABEL[status]}
        </span>
        <div className="bulletin-topbar-actions">
          {status === 'conflict' && <button className="bulletin-pill" onClick={() => location.reload()}>Reload latest</button>}
          {status === 'signed-out' && <button className="bulletin-pill" onClick={() => location.reload()}>Sign in again</button>}
          <a className="bulletin-pill" href="/bulletin/">Public view</a>
        </div>
      </motion.header>

      <motion.nav
        className="bulletin-dock"
        aria-label="Bulletin tools"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...spring, delay: reduced ? 0 : 0.08 }}
      >
        <DockButton label="Select (V)" active={tool === 'select'} onClick={() => editor.setCurrentTool('select')}><MousePointer2 /></DockButton>
        <DockButton label="Pan (H)" active={tool === 'hand'} onClick={() => editor.setCurrentTool('hand')}><Hand /></DockButton>
        <span className="bulletin-dock-rule" />
        <DockButton label="Note (N)" onClick={() => addCard(editor, 'bulletin-note')}><StickyNote /></DockButton>
        <DockButton label="Message (M)" onClick={() => addCard(editor, 'bulletin-message')}><Quote /></DockButton>
        <DockButton label="Image (I)" onClick={() => fileInput.current?.click()}><ImagePlus /></DockButton>
        <span className="bulletin-dock-rule" />
        <DockButton label="Fit everything (Shift+1)" onClick={() => editor.zoomToFit({ animation: { duration: 300 } })}><Maximize /></DockButton>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          multiple
          hidden
          onChange={e => {
            addImages(e.currentTarget.files);
            e.currentTarget.value = '';
          }}
        />
      </motion.nav>

      <AnimatePresence>
        {selected.length > 0 && !editing && (
          <motion.div
            className="bulletin-inspector"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={spring}
          >
            <button
              className="bulletin-visibility"
              data-public={allPublic || undefined}
              onClick={() => setVisibility(!allPublic)}
              aria-pressed={allPublic}
              title={allPublic ? 'Visible on /bulletin. Click to make private.' : 'Only you can see this. Click to share on /bulletin.'}
            >
              {allPublic ? <Globe2 /> : <Lock />}
              {allPublic ? 'Public' : 'Private'}
            </button>
            {toned.length > 0 && (
              <div className="bulletin-tones" role="group" aria-label="Colour">
                {TONES.map(t => (
                  <button
                    key={t}
                    className={`bulletin-swatch bulletin-tone-${t}`}
                    aria-label={t}
                    aria-pressed={toned.every(s => (s.props as { tone: string }).tone === t)}
                    onClick={() => setTone(t)}
                  />
                ))}
              </div>
            )}
            {selected.length === 1 && selected[0].type === 'image' && <CaptionField editor={editor} shape={selected[0]} />}
            <DockButton label="Delete" onClick={() => editor.deleteShapes(selected.map(s => s.id))}><Trash2 /></DockButton>
          </motion.div>
        )}
      </AnimatePresence>

      <Today editor={editor} />
      <AnimatePresence>
        {count === 0 && !editing && status !== 'signed-out' && (
          <motion.div key="empty" className="bulletin-empty" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.6 }}>
            <p className="bulletin-empty-title">An open field.</p>
            <p>Add a note, a line worth coming back to, or drop in an image.</p>
          </motion.div>
        )}
        {status === 'signed-out' && (
          <motion.div key="signed-out" className="bulletin-empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <p className="bulletin-empty-title">This board is private.</p>
            <p>Sign in through Cloudflare Access to open it, or see the <a href="/bulletin/">public view</a>.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function DockButton({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button className="bulletin-dock-button" aria-label={label} title={label} aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}

function CaptionField({ editor, shape }: { editor: Editor; shape: TLShape }) {
  const alt = (shape.props as { altText?: string }).altText ?? '';
  return (
    <input
      className="bulletin-caption-input"
      placeholder="Caption"
      value={alt}
      onChange={e => editor.updateShape({ id: shape.id, type: 'image', props: { altText: e.currentTarget.value } })}
      onKeyDown={e => e.stopPropagation()}
    />
  );
}

/** One message surfaced each day: dated for today, or a steady pick for the day. */
function Today({ editor }: { editor: Editor }) {
  const day = useMemo(() => localDay(), []);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(TODAY_KEY) === day;
    } catch {
      return false;
    }
  });
  // Pick once the board has loaded, so writing a new message does not pop it up.
  const [message, setMessage] = useState<MessageShape | undefined>();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      const messages = editor.getCurrentPageShapes().filter((s): s is MessageShape => s.type === 'bulletin-message');
      setMessage(messageForDay(messages, day));
      setReady(true);
    }, 600);
    return () => clearTimeout(t);
  }, [editor, day]);
  if (!message || !ready) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(TODAY_KEY, day);
    } catch {
      /* ignore */
    }
  };
  const go = (id: TLShapeId) => {
    const bounds = editor.getShapePageBounds(id);
    if (bounds) editor.zoomToBounds(bounds.clone().expandBy(160), { animation: { duration: 500 } });
    editor.select(id);
    dismiss();
  };

  return (
    <AnimatePresence>
      {!dismissed && (
        <motion.aside
          className="bulletin-today"
          initial={{ opacity: 0, y: -12, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <p className="bulletin-today-label"><Sun aria-hidden="true" /> Today</p>
          <blockquote>{message.props.text}</blockquote>
          <div className="bulletin-today-actions">
            <button className="bulletin-pill" onClick={() => go(message.id)}>Show on the board</button>
            <button className="bulletin-icon-button" aria-label="Dismiss for today" onClick={dismiss}><X /></button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
