// Generate picker thumbnails directly from the portraits, in catalog order.
// Only the selected full-size portrait is needed on a cold homepage visit.
import sharp from 'sharp';
import { art, themes } from '../../../../lib/appearance.json';

export async function GET() {
  const size = 160;
  const cells = [];
  for (const [row, theme] of themes.entries()) {
    for (const [column, style] of art.entries()) {
      const original = theme.id === 'dusk';
      const key = style.id === 'sculpt'
        ? (original ? 'sculpt' : theme.id)
        : 'styles/' + style.id + '/' + (original ? 'home' : theme.id);
      const input = await sharp('public/portfolio/art/' + key + '.webp')
        .resize(size, size, { fit: 'contain', position: 'south', background: 'transparent' })
        .png().toBuffer();
      cells.push({ input, top: row * size, left: column * size });
    }
  }
  const pixels = await sharp({ create: {
    width: art.length * size, height: themes.length * size, channels: 4, background: 'transparent',
  } }).composite(cells).webp({ quality: 64, alphaQuality: 72 }).toBuffer();
  return new Response(new Uint8Array(pixels), { headers: { 'Content-Type': 'image/webp' } });
}
