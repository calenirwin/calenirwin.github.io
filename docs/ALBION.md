# Albion

## The current look (December 28, 2026)

The illustrated home and the archive share a handwritten CI: the C and a cursive capital I. Keep the same path in the header (`src/components/Mark.astro`) and favicon.

- Home fits one viewport. Cale and Jasper sit between three illustrated links (About, Projects, Writing) and the name, which fits inside the page edges and is only ever scaled down evenly.
- Show the handwritten label above the hovered or keyboard-focused illustration. When the visitor leaves the navigation, restore the current page’s label. The lettering just touches the top of the illustration. The header is transparent at the top. As text scrolls underneath, the background fades in and the initials stay still.
- Keep the outgoing page visible while preparing the destination. Fade its viewport over the new page for 520 ms, keeping links active throughout. Permanent links use the same fade where supported. Preserve the content fade fallback and immediate reduced-motion navigation. Run `python tests/browser_about.py` for delayed and interrupted navigation.
- Align the Toronto skyline and the last contact icon with the edges of the name. Animate weather over the CN Tower and Rogers Centre using Open-Meteo conditions. Keep the Toronto time and temperature in Celsius next to the skyline. Home and About share five illustrated links in this order — email, calendar, résumé, LinkedIn and GitHub. Keep the accessible names and 44px targets.
- The calendar link shows the current day of the month in Toronto on Home and About. Without JavaScript it shows a small calendar grid. Run `python tests/browser_weather.py` to check the clock and midnight rollover.
- The header uses small navigation sheets. Load the larger illustrations on demand for the homepage previews and Writing desk.
- The homepage (`#about`) and `/about/` share the same letter and Jasper animation. Edit the greeting, introduction, body and Jasper dedication in `content/pages/about.md`. Markdown thematic breaks alternate the text and illustrations. Jasper sniffs a dandelion, chases the seeds, pounces and naps. Keep each animation replayable by keyboard and touch. Keep the drawings still for reduced motion. Earlier Story bookmarks open this profile.
- Use `{age}` within the Jasper dedication for his age in whole years. The month of his birthday in Toronto determines when it changes. Without JavaScript the sentence reads naturally without the age. Keep his bobbed tail consistent in every pose. The optional photo gallery uses descriptions and captions from Pages CMS.
- Résumé opens the PDF configured in `content/pages/cv.md`. That file also supplies the printable experience and education page at `/cv/`. Legacy links such as `#about/resume`, `#cv` and `/about/#cv` lead to that document.
- The site preloads the selected first illustration. Hover, keyboard focus and touch can prepare a destination. The small WebP sheets in `/portfolio/art/light/` are produced at build time from the original art. Keep their sprite positions, CSS and preload paths in sync.
- At home the CI in `Mark.astro` always draws both strokes while artwork loads. It settles into the header once the drawing and the art are ready. Fast interior loads skip this opening. Later waits use a finished signature in the illustration slot. Keep the delay, timeout, reduced-motion fallback and cancellation on interaction in `src/lib/arrival.js`. Run `python tests/browser_about.py` and `python tests/browser_loading.py` against a clean build for delayed responses and navigation. `python tests/measure_loading.py` reports the file sizes requested in a cold mobile viewport, before transfer compression.
- Projects shows three miniature browser windows. Each has a single caption from the project description. Keep the project names as visually hidden headings. Click a neighbouring window, swipe, or use the arrow keys to rotate through them. The centre window opens its site in a new tab. Without JavaScript, every preview is a direct link with a caption.
- The six paint combinations in `art/nav/paints.webp` follow theme order. All 14 art styles have outfits for Original, Gielinor, Skyrim, Leonida, Camelot and Christmas. About, Writing, articles and the on-screen CV use the same landscape as Home. Keep the CMS portrait and Jasper’s yellow bandana on About.
- The Northstar nameplate and the other 17 choices use single-colour title fonts. These subsets contain only the letters in Calen Irwin. Keep their metrics in `src/lib/appearance.json` and use full fonts for article text. The Chibi styles use the `scenery` field to share an Original landscape. Each has a matching on-demand pose for Pet Jasper in every outfit. Keep stored IDs stable when changing labels.
- A saved theme takes precedence over `defaultTheme` in `src/lib/appearance.json`. Reset to default clears the saved theme so later changes to the site default apply. Changing only the art style or font leaves that choice alone. Hovering only previews a font. Clicking outside, the close button and Escape keep the selection. Escape in the font gallery returns to the main settings first. The home page arrow keys and swipe gestures still cycle the theme. Site navigation and illustrations are silent.
- Appearance opens as a centred modal. Keep the underlying page at its original size and scroll position. The preview shares the current landscape, portrait and lettering. Keep the full-size artwork visible until the new scene decodes, then crossfade once. Use the thumbnail sheets only in the choice grid. The build generates `styles/wardrobe.webp` from the full-size portraits. Each row is a theme and each column is an art style in catalog order, with 160 × 160 cells aligned to the bottom. The 4 × 4 scenery sheet uses 430 × 160 cells, with the five extra themes last. Christmas uses separate wide and tall compositions. Keep the image choices in `first-paint.js` and `main.js` aligned with the homepage and picker media queries. Honour reduced motion on both entry and exit.
- Theme changes use a 520 ms crossfade. Keep `lookTiming` in sync with `--blend`, isolate the panorama from the sky and preserve its outgoing crop on narrow screens. Run `python tests/browser_appearance.py` to check interrupted fades and reduced motion.
- For non-Default styles, keep the Original assets in `art/styles/<style>/`. Each additional theme uses `<theme>.webp` and a horizontal `<theme>-scenes.webp` strip with About, Projects and Writing in three square cells. Chibi styles also use `<theme>-pet.webp`. The build creates lightweight navigation strips. Run `python tests/browser_wardrobe.py` against the build to check every combination.
- Keep artwork, type and scene styles in `public/portfolio/`. Edit the project sequence in `content/portfolio.json` and its titles, descriptions and HTTPS destinations in the matching published files in `content/projects/`.

## Writing and projects

- The illustrated header, lettering, theme settings and colours come from the same layout for the homepage and the permanent article URLs.
- The Writing desk and RSS list only published posts. The full article and its interactive figure share one source. The two original hash links still lead to the same essays.
- `ProjectGallery.astro` supplies the same markup to the homepage template and the static project routes. Keep `ProjectPreview.astro` in sync with each landing page. The ridge and mark come from [Glatisant](https://glatisant.ventures/), the catalogue artwork from [Composable Engineering](https://composable.engineering/) and the scout and sky from [Dumb Gull](https://dumbgull.com/). The optimized local copies are in `public/portfolio/art/projects/`.
- The public Breadcrumbs and Bulletin pages are archived under src/archive. Their backing data and the private Bulletin editor remain separate from portfolio navigation.

## The previous look (December 2026)

- Restraint first: one moment per page, few words, no invented copy.
- Colour: one light ground on every page. Near-black ink `#1D1517` on warm white `#FAF8F5`.
  Burgundy `#4B0F1F` is the accent, used sparingly: the mark, primary actions, artwork
  grounds, the home sun. Sky `#BBDDF2` is a quiet fill; moss only for the "Now" status.
  Roles live in `src/styles/tokens.css`; build on the roles, not on hex values.
- One header on every page, home and the public Bulletin included
  (`src/components/SiteHeader.astro`). The footer is one quiet line: the year and name on the
  left, three plain links on the right.
- Type: Inter Tight, 400 and 500. One family; `--serif` is an alias of `--sans`.
- Mark: the half sun (`src/components/Mark.astro`, `public/favicon.svg`).
- Texture: a receding field of small crosses, after the scattered crosses on King
  Pellinore's arms.
- Home (`src/pages/index.astro`): the introduction from `content/pages/home.md`, the field
  of crosses on a canvas (they sway, turn as the pointer passes and flip as a press ripples
  out; still under reduced motion, absent without JavaScript), a plain half sun on the
  horizon that leans after the pointer. The page fits one screen; the footer's hairline is
  the horizon.
- Projects lists the site's apps (`src/lib/apps.ts`, "Now") and the written-up projects
  ("Once") as rows. The studio page is gone.
- There is no CV page for now. `content/pages/cv.md` stays for the editor and the chat assistant.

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
- Page transitions use Astro's ClientRouter; post and project titles morph between list
  and detail pages through `transition:name`. Lists reveal on scroll with CSS
  scroll-driven animation where supported. All motion is off under reduced motion.

- App stylesheets (`breadcrumbs.css`, `bulletin.css`) start with
  `@layer theme, base, components, utilities;` because Vite may link them before the shared
  albion.css chunk, which would otherwise let Tailwind's preflight override them.
- Imagery follows docs/IMAGERY.md: free Unsplash photos shown in one duotone
  (deep burgundy to sky or chalk, with grain) and generated Go-board sigils for people. No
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
