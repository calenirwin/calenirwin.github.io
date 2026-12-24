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

const modules = files.filter(file => file.endsWith('.js'));
export const imports = Object.fromEntries(modules.map(name => ['/portfolio/' + name, assetUrl(name)]));
const sheets = ['site', 'interiors', 'library', 'edition', 'reading', 'refine', 'looks', 'about', 'field', 'masthead']
  .map(name => name + '.css');

// One render-blocking request in production. Keep the CSS at /portfolio/ so
// the existing relative font and artwork paths still resolve.
export const css = sheets.map(file => readFileSync('public/portfolio/' + file, 'utf8')).join('\n');
const digest = createHash('sha256').update(css).digest('hex').slice(0, 12);
export const styles = import.meta.env.DEV ? sheets.map(assetUrl) : ['/portfolio/bundle.css?v=' + digest];
