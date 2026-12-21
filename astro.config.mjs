import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import rehypeSanitize from 'rehype-sanitize';

export default defineConfig({
  site: 'https://calenirwin.com',
  output: 'static',
  trailingSlash: 'always',
  integrations: [mdx({ extendMarkdownConfig: false }), react(), sitemap({ filter: page => !page.includes('/bulletin/me/') && !/\/(cv|library)\/$/.test(page) })],
  markdown: { processor: unified({ rehypePlugins: [rehypeSanitize] }) },
  // In `npm run dev`, /api/* goes to `npx wrangler dev` (the Rust Worker) on port 8787.
  vite: { plugins: [tailwindcss()], server: { proxy: { '/api': 'http://127.0.0.1:8787' } } },
});
