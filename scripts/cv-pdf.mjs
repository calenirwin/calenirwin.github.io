// Print /cv/ to public/files/calen-irwin-cv.pdf so the PDF matches the page.
// Run `npm run build && npm run preview` first, then `npm run cv:pdf`.
// Needs Playwright with Chromium (not a project dependency).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://127.0.0.1:4321/cv/';
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(url, { waitUntil: 'networkidle' });
await page.pdf({ path: 'public/files/calen-irwin-cv.pdf', format: 'A4', printBackground: true });
await browser.close();
console.log('Wrote public/files/calen-irwin-cv.pdf from', url);
