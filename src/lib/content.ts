import portfolio from '../../content/portfolio.json';
import { getCollection } from 'astro:content';
export async function publishedPosts() {
  return (await getCollection('posts', ({ data }) => data.published)).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}
export async function publishedProjects() {
  return (await getCollection('projects', ({ data }) => data.published)).sort((a, b) => a.data.order - b.data.order);
}
export const dateLabel = (date: Date) => new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date);
export const readingMinutes = (body = '') => Math.max(1, Math.ceil(body.replace(/[`#>*_[\]()!-]/g, ' ').trim().split(/\s+/).filter(Boolean).length / 220));

// A linked book uses its published project page as the single source of copy and links.
type Cover = { id: string; published: boolean; project?: string; name?: string; body?: string; status?: string };
export async function visibleCovers() {
  const pages = new Map((await publishedProjects()).map(p => [p.id, p.data]));
  return portfolio.projects.flatMap((book: Cover) => {
    if (book.published !== true) return [];
    const page = book.project ? pages.get(book.project) : undefined;
    if (book.project && !page) return [];
    return [{
      ...book,
      name: page?.title ?? book.name ?? '',
      body: page?.description ?? book.body ?? '',
      status: page?.status ?? book.status ?? '',
      demo: page?.demo ?? '',
      github: page?.github ?? '',
    }];
  });
}
export type Book = Awaited<ReturnType<typeof visibleCovers>>[number];
