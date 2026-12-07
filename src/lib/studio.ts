// The small apps that live on this site, for the studio index and the home page.
export type StudioApp = {
  id: 'breadcrumbs' | 'bulletin' | 'assistant';
  name: string;
  kicker: string;
  blurb: string;
  href?: string;
  action: string;
};

export const studioApps: StudioApp[] = [
  {
    id: 'breadcrumbs',
    name: 'Breadcrumbs',
    kicker: 'An antisocial network',
    blurb: 'No posts and no followers. Each trail is a map of what someone reads, and a calm feed built from it. Walk one, take a branch, grow your own.',
    href: '/breadcrumbs/',
    action: 'Walk a trail',
  },
  {
    id: 'bulletin',
    name: 'Bulletin',
    kicker: 'An endless board',
    blurb: 'Notes, lines worth coming back to and images, pinned to one open field. Most of it is private; a small corner is shared.',
    href: '/bulletin/',
    action: 'See the public corner',
  },
  {
    id: 'assistant',
    name: 'Ask',
    kicker: 'A site assistant',
    blurb: 'A small assistant that knows this site. It can answer questions about the work, pass a note to Calen, or find a time to talk.',
    action: 'Start a conversation',
  },
];
