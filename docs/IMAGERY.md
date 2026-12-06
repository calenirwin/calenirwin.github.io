# Image world

One visual world for the site's apps, starting with the Breadcrumbs cast of *The
Infinity Machine*. Two kinds of image, both in the Albion palette:

- **Plates (places and themes).** Free Unsplash photographs of the places and objects
  in the story: a chessboard, Go stones, Seoul, London, a lab bench, a lighthouse in
  fog, a data centre, the night sky. Each is baked into one duotone, deep blue
  (#052D46) to mist (#A4D9E5) for `night` plates or to sand (#DCD3BC) for `day`
  plates, with a soft S-curve and a fine grain strongest in the mid-tones. The duotone
  is what makes unrelated stock photos read as one world.
- **Sigils (people).** We never show likenesses of real people: no stock look-alikes,
  no AI-generated portraits. Each person gets a sigil instead, a position on a 7×7 Go
  board grown stone by stone from their id (`sigil()` in `src/lib/world.ts`). Same
  name, same position, forever. The stones fall into place one by one when shown.

No image on the site is AI-generated.

## Files

- `content/imagery/world.json`: the manifest. `plates` lists Unsplash photo ids with
  tone, alt text and a one-line subject. `crumbs` maps Breadcrumbs crumb ids to plates;
  a person or source without an entry borrows the plate of its first mapped topic.
  `trails` sets the plate shown before a crumb is picked.
- `scripts/imagery.mjs` (`npm run imagery`): downloads each new plate through
  Unsplash's download endpoint, refuses Unsplash+ photos, applies the treatment and
  writes `public/images/world/<id>-1600.avif`, `<id>-800.avif` and `<id>-800.webp`
  (about 100 KB, 30 KB and 50 KB) plus the photographer in
  `content/imagery/credits.json`. Already-baked plates are skipped; `--force`
  re-bakes all of them after a treatment change.
- `.github/workflows/imagery.yml`: runs the bake on pull requests that change the
  manifest or script and commits the files back to the branch, because the cloud
  sandbox cannot reach Unsplash. It can also be run by hand from the Actions tab.
- `src/components/world/Plate.tsx` and `Sigil.tsx`: render a plate (AVIF with WebP
  fallback, lazy, fixed 8:5 box so nothing shifts) with an optional sigil and credit.
  A plate that has not been baked yet renders as a generated gradient in its tone.

## Changing a photo

Find a free photo on unsplash.com (not one marked Unsplash+), copy the id at the end
of its URL into `world.json`, and push. CI bakes it within a minute or two.

## Licensing

Photos are used under the [Unsplash License](https://unsplash.com/license): free for
commercial and non-commercial use, no permission needed. Attribution is not required,
but each plate credits its photographer and links back to Unsplash with referral
parameters anyway. We self-host the treated files instead of hotlinking, so the
Unsplash API guidelines for apps (hotlinking, API keys) do not apply. Don't use these
plates to build a stock-photo collection or sell them unaltered.

## Cost and speed

Everything is static: no image service, no API key, no runtime cost. Plates are
under 100 KB at full width and about 30 KB in the Breadcrumbs side panel, and load
lazily except the first one on screen.
