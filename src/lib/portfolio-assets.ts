import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

// Public files bypass Astro's bundler. Give each one a stable URL until its bytes
// change, including the relative imports inside the navigation and writing modules.
const files = readdirSync('public/portfolio').filter(name => /\.(css|js)$/.test(name));
files.push('vendor/geo.js');

export function assetUrl(name: string) {
  const path = '/portfolio/' + name;
  if (import.meta.env.DEV) return path;
  const version = createHash('sha256').update(readFileSync('public' + path)).digest('hex').slice(0, 12);
  return path + '?v=' + version;
}

const modules = files.filter(file => file.endsWith('.js') && file !== 'appearance.js');
export const imports = Object.fromEntries(modules.map(name => ['/portfolio/' + name, assetUrl(name)]));
export const styles = ['site', 'interiors', 'library', 'edition', 'reading', 'refine', 'looks']
  .map(name => assetUrl(name + '.css'));
