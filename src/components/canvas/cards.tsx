// Presentational cards shared by the editor shapes and the public canvas.
import type { PointerEvent as ReactPointerEvent } from 'react';
import { parseNote } from './model';

export function toneClass(tone?: string) {
  return `canvas-tone-${tone || 'paper'}`;
}

interface NoteCardProps {
  title: string;
  body: string;
  tone?: string;
  isPublic?: boolean;
  onToggle?: (lineIndex: number) => void;
}

export function NoteCard({ title, body, tone, isPublic, onToggle }: NoteCardProps) {
  const lines = parseNote(body);
  const stop = (e: ReactPointerEvent) => e.stopPropagation();
  return (
    <article className={`canvas-card canvas-note ${toneClass(tone)}`}>
      {isPublic && <PublicDot />}
      <h3 className="canvas-note-title">{title || 'Untitled'}</h3>
      <div className="canvas-note-body">
        {lines.map((line, i) =>
          line.kind === 'check' ? (
            <label key={i} className="canvas-check" data-done={line.done || undefined}>
              <input
                type="checkbox"
                checked={line.done}
                disabled={!onToggle}
                onPointerDown={stop}
                onChange={() => onToggle?.(i)}
              />
              <span>{line.text}</span>
            </label>
          ) : (
            <p key={i}>{line.text || ' '}</p>
          ),
        )}
      </div>
    </article>
  );
}

export function MessageCard({ text, tone, date, isPublic }: { text: string; tone?: string; date?: string; isPublic?: boolean }) {
  const size = Math.max(22, Math.min(64, 900 / Math.max(14, text.length)));
  return (
    <figure className={`canvas-card canvas-message ${toneClass(tone)}`}>
      {isPublic && <PublicDot />}
      <blockquote style={{ fontSize: `${size}px` }}>{text || 'Write something to come back to.'}</blockquote>
      {date && <figcaption>Resurfaces {formatDay(date)}</figcaption>}
    </figure>
  );
}

export function PhotoCaption({ caption, isPublic }: { caption?: string; isPublic?: boolean }) {
  return (
    <>
      {isPublic && <PublicDot />}
      {caption && <figcaption className="canvas-photo-caption">{caption}</figcaption>}
    </>
  );
}

export function PublicDot() {
  return <span className="canvas-public-dot" title="Public" aria-label="Public" />;
}

function formatDay(day: string) {
  const d = new Date(`${day}T12:00:00`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
