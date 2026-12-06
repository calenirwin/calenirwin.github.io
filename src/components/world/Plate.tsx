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

/**
 * One plate of the image world: a duotone photo (or, before it is baked, a
 * generated gradient in the same tone) with an optional sigil and a credit.
 */
export default function Plate({ plate, sigil, sizes = '(min-width: 900px) 420px, 100vw', eager = false, caption = true, className = '' }: Props) {
  const { photo } = plate;
  return (
    <figure className={`world-plate ${className}`} data-tone={plate.tone}>
      <div className="world-plate-frame">
        {photo ? (
          <picture>
            <source type="image/avif" srcSet={photo.srcset} sizes={sizes} />
            <img src={photo.fallback} alt={plate.alt} width={800} height={500} loading={eager ? 'eager' : 'lazy'} decoding="async" />
          </picture>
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
