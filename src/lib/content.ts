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

// The portfolio controls order and visibility. Each published page owns its destination and copy.
export async function visibleProjects() {
  const pages = new Map((await publishedProjects()).map(p => [p.id, p.data]));
  return portfolio.projects.flatMap(({ id, project, published }) => {
    const page = pages.get(project || id);
    if (published !== true || !page?.demo || !page.demo.startsWith('https://')) return [];
    return [{ id, name: page.title, body: page.description, demo: page.demo }];
  });
}
export type Project = Awaited<ReturnType<typeof visibleProjects>>[number];
