// Custom tldraw shapes for the Bulletin: notes, motivational messages, and
// images with captions. Visibility lives in shape.meta.public on every shape.
import type { KeyboardEvent } from 'react';
import {
  BaseBoxShapeUtil,
  HTMLContainer,
  ImageShapeUtil,
  T,
  useIsEditing,
  type TLImageShape,
  type TLShape,
} from 'tldraw';
import { MessageCard, NoteCard, PhotoCaption } from './cards';
import { isPublic, toggleNoteLine, TONES } from './model';

declare module 'tldraw' {
  export interface TLGlobalShapePropsMap {
    'bulletin-note': { w: number; h: number; title: string; body: string; tone: string };
    'bulletin-message': { w: number; h: number; text: string; date: string; tone: string };
  }
}

export type NoteShape = TLShape<'bulletin-note'>;
export type MessageShape = TLShape<'bulletin-message'>;

const tone = T.literalEnum(...TONES);

function rect(w: number, h: number, r = 14) {
  const path = new Path2D();
  path.roundRect(0, 0, w, h, r);
  return path;
}

function NoteEditor({ shape, util }: { shape: NoteShape; util: NoteShapeUtil }) {
  const editing = useIsEditing(shape.id);
  const editor = util.editor;
  const update = (props: Partial<NoteShape['props']>) =>
    editor.updateShape<NoteShape>({ id: shape.id, type: 'bulletin-note', props });
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') editor.setEditingShape(null);
  };

  if (!editing) {
    return (
      <NoteCard
        title={shape.props.title}
        body={shape.props.body}
        tone={shape.props.tone}
        isPublic={isPublic(shape)}
        onToggle={i => update({ body: toggleNoteLine(shape.props.body, i) })}
      />
    );
  }
  return (
    <article className={`bulletin-card bulletin-note bulletin-tone-${shape.props.tone} is-editing`} onPointerDown={e => e.stopPropagation()}>
      <input
        className="bulletin-note-title"
        value={shape.props.title}
        placeholder="Title"
        autoFocus
        onChange={e => update({ title: e.currentTarget.value })}
        onKeyDown={e => {
          onKey(e);
          if (e.key === 'Enter') {
            e.preventDefault();
            (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
          }
        }}
      />
      <textarea
        className="bulletin-note-body"
        value={shape.props.body}
        placeholder={'Write freely.\n[ ] Start a line with [ ] for a checklist'}
        onChange={e => update({ body: e.currentTarget.value })}
        onKeyDown={onKey}
      />
    </article>
  );
}

export class NoteShapeUtil extends BaseBoxShapeUtil<NoteShape> {
  static override type = 'bulletin-note' as const;
  static override props = { w: T.number, h: T.number, title: T.string, body: T.string, tone };

  getDefaultProps(): NoteShape['props'] {
    return { w: 280, h: 300, title: '', body: '', tone: 'paper' };
  }
  override canEdit() {
    return true;
  }
  override getShapeName() {
    return 'Note';
  }
  component(shape: NoteShape) {
    return (
      <HTMLContainer style={{ width: shape.props.w, height: shape.props.h, pointerEvents: 'all' }}>
        <NoteEditor shape={shape} util={this} />
      </HTMLContainer>
    );
  }
  getIndicatorPath(shape: NoteShape) {
    return rect(shape.props.w, shape.props.h);
  }
}

function MessageEditor({ shape, util }: { shape: MessageShape; util: MessageShapeUtil }) {
  const editing = useIsEditing(shape.id);
  const editor = util.editor;
  const update = (props: Partial<MessageShape['props']>) =>
    editor.updateShape<MessageShape>({ id: shape.id, type: 'bulletin-message', props });
  if (!editing) {
    return <MessageCard text={shape.props.text} tone={shape.props.tone} date={shape.props.date} isPublic={isPublic(shape)} />;
  }
  return (
    <figure className={`bulletin-card bulletin-message bulletin-tone-${shape.props.tone} is-editing`} onPointerDown={e => e.stopPropagation()}>
      <textarea
        value={shape.props.text}
        autoFocus
        placeholder="Something to come back to"
        onChange={e => update({ text: e.currentTarget.value })}
        onKeyDown={e => e.key === 'Escape' && editor.setEditingShape(null)}
      />
      <label className="bulletin-message-date">
        Resurface on
        <input type="date" value={shape.props.date} onChange={e => update({ date: e.currentTarget.value })} />
      </label>
    </figure>
  );
}

export class MessageShapeUtil extends BaseBoxShapeUtil<MessageShape> {
  static override type = 'bulletin-message' as const;
  static override props = { w: T.number, h: T.number, text: T.string, date: T.string, tone };

  getDefaultProps(): MessageShape['props'] {
    return { w: 420, h: 220, text: '', date: '', tone: 'mist' };
  }
  override canEdit() {
    return true;
  }
  override getShapeName() {
    return 'Message';
  }
  component(shape: MessageShape) {
    return (
      <HTMLContainer style={{ width: shape.props.w, height: shape.props.h, pointerEvents: 'all' }}>
        <MessageEditor shape={shape} util={this} />
      </HTMLContainer>
    );
  }
  getIndicatorPath(shape: MessageShape) {
    return rect(shape.props.w, shape.props.h);
  }
}

/** The built-in image shape, with its alt text shown as a caption. */
export class PhotoShapeUtil extends ImageShapeUtil {
  override component(shape: TLImageShape) {
    return (
      <>
        {super.component(shape)}
        <HTMLContainer className="bulletin-photo-overlay" style={{ width: shape.props.w, height: shape.props.h }}>
          <PhotoCaption caption={shape.props.altText} isPublic={isPublic(shape)} />
        </HTMLContainer>
      </>
    );
  }
}

export const shapeUtils = [NoteShapeUtil, MessageShapeUtil, PhotoShapeUtil];
