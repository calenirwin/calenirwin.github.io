# Breadcrumbs

An antisocial network: nobody posts. A **trail** is a map of what someone follows
(topics, people, publications, research feeds) and a calm, chronological feed built
from it. Visitors walk a trail, follow a crumb, and **take a branch** into their own.

Routes: `/breadcrumbs/` (Cale's trail) and `/breadcrumbs/{handle}/` (other trails).

## Editing a trail

Trails are JSON files in [`content/breadcrumbs/`](../content/breadcrumbs/), one per
handle, validated by the `breadcrumbs` collection in `src/content.config.ts`.

```json
{
  "handle": "cale", "name": "Calen Irwin", "blurb": "…", "sample": false,
  "nodes": [
    { "id": "rust", "kind": "topic", "label": "Rust", "note": "…" },
    { "id": "rust-blog", "kind": "source", "label": "Rust Blog", "url": "https://blog.rust-lang.org/", "feed": "https://blog.rust-lang.org/feed.xml" }
  ],
  "edges": [["rust-blog", "rust", "covers"]]
}
```

- `kind` is `topic`, `person`, `source` (a publication) or `paper` (a research feed).
- A crumb id means the same thing on every trail: reuse the id when two trails share
  a source, and keep its `feed` identical (`tests/breadcrumbs.test.mjs` checks this).
  Shared ids are how trails "cross" and how taken branches merge.
- Edges are `[from, to, relation]`. Topics can link to topics.
- `cale.json` is Cale's trail: Demis Hassabis and the cast of Sebastian Mallaby's
  *The Infinity Machine* (DeepMind, the AGI race, AI for science). The other three are
  clearly labelled sample trails so browsing works before there are real accounts.

## How the feed is built

1. **Build-time snapshot.** `npm run breadcrumbs:snapshot` fetches every feed once and
   writes `src/data/breadcrumbs-snapshot.json` (gitignored). CI runs it before each
   build, so the static pages ship real items even on GitHub Pages. A feed that is
   down is skipped; the script never fails the build.
2. **Live items.** Once the Worker is deployed, the island calls
   `GET /api/breadcrumbs/feed?ids=a,b,c` (`api/src/breadcrumbs.rs`). The Worker only
   fetches feeds listed in the site's own `/breadcrumbs/crumbs.json`, parses them with
   `feed-rs`, keeps plain text and http(s) links, and caches each feed for 30 minutes
   in the Cache API. If the API is missing or empty the snapshot stays.

No D1 tables yet: trails live in Git, and "Your trail" lives in the visitor's
`localStorage` (`breadcrumbs:trail`). "Copy as JSON" exports it in the trail-file
shape. Accounts, a scheduled fetch into D1 and `/breadcrumbs/edit` come later
(migrations will be numbered `0300_breadcrumbs_*`).

## Interface

One React island (`src/components/breadcrumbs/BreadcrumbsApp.tsx`) renders the whole
trail on the server: the graph (laid out at build time with `d3-force`, deterministic),
the crumb panel and the snapshot feed, so the page reads fine without JavaScript.
Hydrated, it adds selection (filtering the feed by walking the graph: a topic pulls in
everything within two steps), dragging, keyboard focus (Tab, Enter, Escape), a camera
that leans toward the selected crumb, walking "crumb" dots along its edges, deep links
(`#crumb=rust`) and "Your trail". On narrow screens the graph scrolls sideways.
Ambient float and entrance animations are CSS and switch off under reduced motion.

No counts, likes or popularity anywhere. The only number shown is the size of your
own trail.
