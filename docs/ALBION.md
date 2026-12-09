# Albion

## The current look (December 2026)

Where this section and the ones below disagree, this one wins.

- Restraint first: one moment per page, few words, no invented copy.
- Colour: burgundy `#4B0F1F` and chalk `#F6EEE8`, with sky `#BBDDF2` as the accent and
  moss only for the "Now" status. Day (chalk ground) is the default; `night` on `<html>`
  (the `night` prop of `Base.astro`) puts the same roles on burgundy. Home and Projects are night.
- Type: Inter Tight, 400 and 500. One family; `--serif` is an alias of `--sans`.
- Mark: the half sun (`src/components/Mark.astro`, `public/favicon.svg`).
- Texture: the halftone sun and a receding field of small crosses, after the scattered
  crosses on King Pellinore's arms. One texture at a time.
- Home has no top navigation: the name, the sky (a canvas drawn in `src/pages/index.astro`,
  still under reduced motion, a plain half disc without JavaScript) and four links.
- Projects lists the site's apps (`src/lib/apps.ts`, "Now") and the written-up projects
  ("Once") as rows. The studio page is gone.
- Older component styles that are no longer used remain in `albion.css` until a cleanup pass.

## Albion 2 (December 2026)

Albion 2 keeps the Albion palette and original art, and makes it one system for Astro
pages and React islands:

- [`src/styles/tokens.css`](../src/styles/tokens.css) holds the colour roles (paper,
  surface, ink, deep, muted, sand, mist), type, radius and motion tokens.
- [`src/styles/albion.css`](../src/styles/albion.css) imports Tailwind CSS v4, maps the
  tokens onto Tailwind's theme and shadcn/ui variables, and styles the site's components.
- shadcn/ui components live in `src/components/ui/` (configured in `components.json`).
  In `.astro` files, style links with `buttonVariants()` instead of `<Button asChild>`,
  because Astro passes children to React as static HTML.
- Motion is used only inside islands. The home landscape is `AlbionScene.tsx`: a lake,
  castle crag, standing stones and pine drawn in code (seeded, so SSR and client match;
  no AI-generated or raster art) inside an arched double-ruled window. Five depth layers
  part with the pointer and scroll; mist, water, grass, birds and castle windows move in
  CSS. The 404 page reuses it without the island. Still under reduced motion.
- Page transitions use Astro's ClientRouter; post and project titles morph between list
  and detail pages through `transition:name`. Lists reveal on scroll with CSS
  scroll-driven animation where supported. All motion is off under reduced motion.

- App stylesheets (`breadcrumbs.css`, `bulletin.css`) start with
  `@layer theme, base, components, utilities;` because Vite may link them before the shared
  albion.css chunk, which would otherwise let Tailwind's preflight override them.
- Imagery follows docs/IMAGERY.md: free Unsplash photos shown in the Albion duotone
  (deep to mist or sand, with grain) and generated Go-board sigils for people. No
  likenesses of real people and no AI-generated images.
- `src/lib/api.ts` (`hasApi`) is true in dev and when the build sets `PUBLIC_SITE_API=true`
  (the Cloudflare workflows do). The GitHub Pages build skips every `/api` request.
- Apps degrade without their setup: the chat widget stays hidden, the public Bulletin and
  the private board show a resting state when there is no API (GitHub Pages) or no tldraw
  licence on a production host, and Breadcrumbs renders from content without a feed snapshot.

The notes below describe the original Albion foundation; where they disagree, Albion 2 wins.

Design reference: the Albion project conversation “Update Albion design system”. Albion is an evolving design reference, not a settled brand. The site name remains Calen Irwin.

- Sand #D8CDAA: canvas.
- Deep blue #052D46: text, wordmark, illustration ground.
- Mist blue #A4D9E5: illustration accents and lettering on deep blue; never small body text on sand.
- Tall serif capitals: Cormorant Garamond, self-hosted through Fontsource.
- Simple supporting text and navigation: Inter, self-hosted.
- Space and typography carry hierarchy. No hard divider lines or bordered article cards.
- Sparse original landscape SVG; decorative and omitted from the accessibility tree.
- The Hnefatafl description uses verified repository details; Home, About, and CV contain owner-supplied background. Blog drafts stay unpublished until reviewed. All are editable in Pages CMS.

## Shared foundation

[`src/styles/tokens.css`](../src/styles/tokens.css) is the lightweight source for the
existing palette, font stacks, page and reading widths, gutters, touch targets,
and focus treatment. `global.css` imports it once for every portfolio and blog
route through `Base.astro`. The mobile layout overrides only `--gutter-page`.

Keep these values ordinary CSS custom properties. A related app can copy the
small token file, retain the color roles, and use its own layout and components.
No shared package, framework migration, or repository restructuring is required.
Fonts are supplied by this site's existing Fontsource imports; consumers can use
the fallback stacks without loading additional fonts.

## Navigation checks

Header and footer links have a minimum 44px target. Focus remains visible; the
skip link moves keyboard focus to the main landmark. Index pages use
`aria-current="page"`; a post or project marks its parent section with
`aria-current="location"`.

Run `npm run type-check` and `npm test` (which leaves a clean production build).
For visual checks, run `npm run preview`, inspect home, blog, and a project at
320px and desktop widths, and tab through the shared header and footer. Confirm
that Skip to content focuses main, links do not overlap, the active section has a muted background and `aria-current`, and reduced-motion preferences suppress decorative transitions.

## Reading and playing surfaces

The visual refinement uses Paper #F7F6F2 for reading and Sand #D8CDAA for
illustrations and game surfaces. Deep blue remains primary ink; muted text uses
#465962. Mist stays on dark artwork or selection highlights. Original imagery
and the Cormorant/Inter pairing remain unchanged. Gradients stay inside project
previews; prose has a flat ground. Motion uses transforms without reflow and is
disabled under reduced motion.

Project previews, dialogs and direct routes use the existing collection's title,
description, cover and destination fields. Dedicated project documentation lives
at those destinations. The direct route remains available without JavaScript.

`tests/browser_visual.py` checks the production build with Playwright Chromium;
the pull-request workflow uploads its screenshots and JSON as review evidence.
