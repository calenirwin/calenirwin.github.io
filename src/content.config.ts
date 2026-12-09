import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const publication = { title: z.string(), published: z.boolean().default(false), description: z.string().default('') };
const posts = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './content/blog' }),
  schema: z.object({ ...publication, date: z.coerce.date(), tags: z.array(z.string()).default([]), cover: z.string().default(''), coverAlt: z.string().default('') }),
});
const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/projects' }),
  schema: z.object({ ...publication, order: z.number().default(0), status: z.string().default(''), github: z.union([z.url(), z.literal('')]).default(''), demo: z.union([z.url(), z.literal('')]).default(''), cover: z.string().default(''), coverAlt: z.string().default('') }),
});
// A chapter of the career path on About (the Signal chart).
const chapter = z.object({ label: z.string(), place: z.string().default(''), years: z.string().default(''), text: z.string().default('') });
const pages = defineCollection({
  loader: glob({ pattern: '*.md', base: './content/pages' }),
  schema: z.object({ title: z.string(), description: z.string().default(''), portrait: z.string().default(''), portraitAlt: z.string().default(''), download: z.string().default(''), marks: z.array(z.string()).default([]), chapters: z.array(chapter).default([]) }),
});
// Breadcrumbs trails: what someone follows, never what they post. See docs/BREADCRUMBS.md.
const crumb = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), kind: z.enum(['topic', 'person', 'source', 'paper']), label: z.string(),
  note: z.string().default(''), url: z.url().optional(), feed: z.url().startsWith('https://').optional(),
});
const breadcrumbs = defineCollection({
  loader: glob({ pattern: '*.json', base: './content/breadcrumbs' }),
  schema: z.object({
    handle: z.string().regex(/^[a-z0-9-]+$/), name: z.string(), blurb: z.string().default(''), sample: z.boolean().default(false),
    nodes: z.array(crumb), edges: z.array(z.tuple([z.string(), z.string(), z.string()])),
  }),
});
export const collections = { posts, projects, pages, breadcrumbs };
