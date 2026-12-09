# Image world

One visual world for the site's apps, starting with the Breadcrumbs cast of *The
Infinity Machine*. Two kinds of image, both in the site palette:

- **Plates (places and themes).** Free Unsplash photographs of the places and objects
  in the story: a chessboard, Go stones, Seoul, London, a lab bench, a lighthouse in
  fog, a data centre, the night sky. Each is shown in one duotone, deep burgundy
  (#350612) to sky (#BBDDF2) for `night` plates or to chalk (#F6EEE8) for `day`
  plates, with a soft S-curve and a fine grain overlay. The duotone is what makes
  unrelated stock photos read as one world. It is an SVG filter applied in the
  browser, so the photos are never stored or altered on our side.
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
- `scripts/imagery.mjs` (`npm run imagery`): looks up each new plate through the
  official Unsplash API, refuses Unsplash+ photos, and records its image URL and
  photographer in `content/imagery/credits.json`. Needs `UNSPLASH_ACCESS_KEY`.
- `.github/workflows/imagery.yml`: runs that lookup on pull requests that change the
  manifest and commits `credits.json` back to the branch, because the cloud sandbox
  cannot reach Unsplash. It can also be run by hand from the Actions tab.
- `src/components/world/Plate.tsx` and `Sigil.tsx`: render a plate (hotlinked from
  Unsplash's image CDN at 800 or 1600 wide, cropped to 8:5, AVIF or WebP as the
  browser supports, lazy, fixed box so nothing shifts) with the duotone filter, an
  optional sigil and the credit. A plate that has not been resolved yet renders as a
  generated gradient in its tone.

## One-time setup

1. At unsplash.com/developers, create an app (the free demo tier, 50 requests an
   hour, is plenty) and copy its Access Key.
2. Add it to the GitHub repository as the Actions secret `UNSPLASH_ACCESS_KEY`.
3. Re-run the "Resolve image world" workflow on the pull request (or push any change
   to `world.json`).

## Changing a photo

Find a free photo on unsplash.com (not one marked Unsplash+), copy the id at the end
of its URL into `world.json`, and push. CI resolves it within a minute.

## Licensing

Photos are used under the [Unsplash License](https://unsplash.com/license) and the
[API guidelines](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines):
images are hotlinked from Unsplash's own URLs, every plate credits its photographer
and Unsplash with referral links, and Unsplash+ photos are refused. Don't use the
plates to build a stock-photo collection or sell them.

## Cost and speed

No image hosting, image service or running cost: Unsplash's CDN serves the files, and
the API is only called in CI when the manifest changes. Side-panel plates are about
30 to 60 KB, load lazily except the first on screen, and sit in a fixed 8:5 box.
