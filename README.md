# Calen Irwin

A personal portfolio and blog using the Albion 2 design system. Astro static site with React islands (shadcn/ui, Tailwind CSS, Motion), Markdown/MDX content, Pages CMS editing, and hosting on GitHub Pages while the move to Cloudflare is prepared.

## Develop

Use Node 22.12 or newer.

With [mise](https://mise.jdx.dev/), run `mise install` to use the pinned Node 22
version in `mise.toml`, matching the major version used by GitHub Actions.

```sh
npm ci
npm run dev
npm run type-check
npm test
npm run build
npm run preview
```

## Hosting

GitHub Pages remains the live host. `wrangler.jsonc` serves the same `dist/` build from
Cloudflare Workers static assets. Once the repository has `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` secrets, pull requests upload a preview version and pushes to
`main` deploy to Cloudflare; without them those steps are skipped. The domain moves only
after the Cloudflare site is reviewed.

## Illustrated home

Astro renders the front page with links to About, Projects and Writing. The modules in
`public/portfolio/` add the illustrated scenes, themes and previews.
The Appearance panel previews art style, theme and lettering. New visitors see the Christmas theme with the Default art style and Northstar lettering. To restore the original landscape for new visitors, set `defaultTheme` in `src/lib/appearance.json` to `dusk`. Signature artwork lives in
`src/components/Mark.astro` and `public/favicon.svg`.

The Toronto skyline includes the CN Tower and Rogers Centre. Its weather animation follows the conditions from
[Open-Meteo](https://open-meteo.com/). The browser requests the weather for downtown
Toronto every 15 minutes while the home page is visible. No geolocation or API key is needed.
The clock runs independently if the forecast is unavailable.

Home and About share a row of contact links and the résumé. In About, separate
passages with Markdown thematic breaks (`---`). Each passage has a Jasper illustration.
Click it or focus it and press Enter to replay the animation. Reduced motion keeps
the illustrations still.

## Content

- `content/pages/`: Home, About, CV.
- `content/portfolio.json` controls the order of the project previews. Keep artwork keys stable. Both the preview and its linked project need `published: true`.
- `content/blog/`: Published Markdown and MDX appear on the illustrated desk, at permanent article URLs and in RSS. Set the optional experiment field to lens or signal to add a live figure. Leave it blank for a regular article.
- `content/projects/` supplies the title, description and HTTPS `demo` link for each project.
- `content/settings.json` holds the site identity, GitHub and LinkedIn profiles, public email and Cal.com booking URL.
- `.pages.yml`: Pages CMS editors and image uploads.

Project previews use local versions of the landing page artwork. Each project keeps its implementation in its own repository.

See [Editing with Pages CMS](docs/EDITING.md) for activation and mobile writing, and [Albion](docs/ALBION.md) for design tokens. The existing article and previous copy are saved locally outside this site as a migration backup.

See [Project status](docs/STATUS.md) for the environment assessment and prioritized next steps.

Every key the site and its apps use, and where each one goes, is in the [setup checklist](docs/SETUP.md).
The [writing plan](docs/WRITING.md) describes a two-week rhythm and the next unpublished draft.

## Subscribe and discover

The blog has an RSS feed at `/rss.xml`, linked in the footer and advertised to feed readers.
`/sitemap-index.xml` and `/robots.txt` help crawlers find the published pages. Drafts
are excluded from article URLs, RSS, and the sitemap.

## Deploy

Pull requests to `main` run type checking and publication tests without deploying.
Pushes to `main` run the same checks and deploy `dist/` to https://calenirwin.com/.
GitHub Pages uses GitHub Actions, the custom domain `calenirwin.com`, and HTTPS enforcement.
The CMS needs the configuration on GitHub and owner authorization before it can edit the repository.
