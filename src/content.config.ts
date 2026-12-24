import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const publication = { title: z.string(), published: z.boolean().default(false), description: z.string().default('') };
const posts = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './content/blog' }),
  schema: z.object({ ...publication,
    experiment: z.enum(['lens', 'signal', '']).optional(),
    summary: z.string().default(''), detail: z.string().default(''),
    date: z.coerce.date(), tags: z.array(z.string()).default([]), cover: z.string().default(''), coverAlt: z.string().default('') }),
});
const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/projects' }),
  schema: z.object({ ...publication, order: z.number().default(0), status: z.string().default(''), github: z.union([z.url(), z.literal('')]).default(''), demo: z.union([z.url(), z.literal('')]).default(''), cover: z.string().default(''), coverAlt: z.string().default('') }),
});
const pages = defineCollection({
  loader: glob({ pattern: '*.md', base: './content/pages' }),
  schema: z.object({
    title: z.string(), description: z.string().default(''),
    greeting: z.string().optional(), introduction: z.string().optional(),
    history: z.array(z.object({
      title: z.string().trim().min(1),
      entries: z.array(z.object({
        place: z.string().trim().min(1), role: z.string().trim().min(1),
        period: z.string().optional(), description: z.string().optional(),
      })).min(1),
    })).default([]),
    jasperBirth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
    outside: z.string().optional(),
    photos: z.array(z.object({
      image: z.string().startsWith('/uploads/'), alt: z.string().trim().min(1), caption: z.string().optional(),
    })).default([]),
    portrait: z.string().default(''), portraitAlt: z.string().default(''), download: z.string().default('') }),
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
