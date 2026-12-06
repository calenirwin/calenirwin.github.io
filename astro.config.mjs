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
  integrations: [mdx({ extendMarkdownConfig: false }), react(), sitemap({ filter: page => !page.includes('/bulletin/me/') })],
  markdown: { processor: unified({ rehypePlugins: [rehypeSanitize] }) },
  vite: { plugins: [tailwindcss()] },
});
