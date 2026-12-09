import type { Plate as PlateData } from '@/lib/world';
import Sigil from './Sigil';

interface Props {
  plate: PlateData;
  /** Draw a person's sigil over the plate. */
  sigil?: string;
  sizes?: string;
  eager?: boolean;
  caption?: boolean;
  className?: string;
}

// Duotone: luminance, a soft S-curve, then deep burgundy to sky (night) or chalk (day).
const DEEP = [0x35, 0x06, 0x12];
const LIGHT = { night: [0xbb, 0xdd, 0xf2], day: [0xf6, 0xee, 0xe8] };
const curve = [0, 0.2, 0.4, 0.6, 0.8, 1].map(t => 0.65 * t + 0.35 * t * t * (3 - 2 * t));
const table = (tone: PlateData['tone'], c: number) => curve.map(t => ((DEEP[c] + (LIGHT[tone][c] - DEEP[c]) * t) / 255).toFixed(3)).join(' ');

function Duotone({ tone }: { tone: PlateData['tone'] }) {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
      <filter id={`world-duotone-${tone}`} colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0" />
        <feComponentTransfer>
          <feFuncR type="table" tableValues={table(tone, 0)} />
          <feFuncG type="table" tableValues={table(tone, 1)} />
          <feFuncB type="table" tableValues={table(tone, 2)} />
        </feComponentTransfer>
      </filter>
    </svg>
  );
}

/**
 * One plate of the image world: a duotone photo (or, before it is baked, a
 * generated gradient in the same tone) with an optional sigil and a credit.
 */
export default function Plate({ plate, sigil, sizes = '(min-width: 900px) 420px, 100vw', eager = false, caption = true, className = '' }: Props) {
  const { photo } = plate;
  return (
    <figure className={`world-plate ${className}`} data-tone={plate.tone}>
      <div className="world-plate-frame">
        {photo && <Duotone tone={plate.tone} />}
        {photo ? (
          <img src={photo.src} srcSet={photo.srcset} sizes={sizes} alt={plate.alt} width={800} height={500} loading={eager ? 'eager' : 'lazy'} decoding="async" style={{ filter: `url(#world-duotone-${plate.tone})` }} />
        ) : (
          <div className="world-plate-generated" role="img" aria-label={plate.alt} />
        )}
        {sigil && <Sigil id={sigil} />}
      </div>
      {caption && (
        <figcaption>
          <span>{plate.subject}</span>
          {photo && (
            <span className="world-credit">
              Photo {photo.photographer ? <>by {photo.profile ? <a href={photo.profile} target="_blank" rel="noopener noreferrer">{photo.photographer}</a> : photo.photographer} </> : ''}
              on <a href={photo.page} target="_blank" rel="noopener noreferrer">Unsplash</a>
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}
