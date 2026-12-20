// CMS copy is plain text. Escape it before it enters any scene's HTML.
export const scenes = JSON.parse(document.getElementById('scene-copy').textContent);
export function escapeText(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
export const safeFields = data => Object.fromEntries(
  Object.entries(data).map(([key, value]) => [key, escapeText(value)])
);
