// Produce small versions at build time, never transcode in the browser.
// Even widths keep each sprite cell aligned on an integer pixel.
import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { art, themes } from '../../../../lib/appearance.json';

export function getStaticPaths() {
  const widths: Record<string, number> = {
    sculpt: 768, christmas: 768, dusk: 1440, atlas: 816, work: 852, writing: 852,
    'jasper-poses': 972, gull: 516, token: 832, once: 708, seba: 708,
    'nav/atlas': 268, 'nav/work': 268, 'nav/writing': 268,
  };
  for (const { id: skin } of themes) {
    if (skin === 'dusk') continue;
    widths[skin + 'land'] = 1440;
    for (const { id } of art) {
      if (id !== 'sculpt') widths[`styles/${id}/${skin}-scenes`] = 396;
    }
    for (const row of ['0', '1']) {
      widths[skin + row] = 852;
      widths['nav/' + skin + row] = 268;
    }
  }
  return Object.entries(widths).map(([asset, width]) => ({ params: { asset }, props: { width } }));
}

export const GET: APIRoute = async ({ params, props }) => {
  const data = await sharp('public/portfolio/art/' + params.asset + '.webp')
    .resize({ width: props.width, withoutEnlargement: true })
    .webp({ quality: 81, alphaQuality: 85 })
    .toBuffer();
  return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'image/webp' } });
};
