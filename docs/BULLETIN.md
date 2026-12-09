# Bulletin

An endless board for notes, lines worth coming back to and moodboard images.
Private by default; any item can be marked public.

| Path | What | Access |
| --- | --- | --- |
| `/bulletin/me/` | The full board, editable (tldraw) | Owner only, through Cloudflare Access |
| `/bulletin/` | Items marked public, read-only (no tldraw, small bundle) | Public |

## How it works

- **Editor**: `src/components/bulletin/BulletinEditor.tsx`, a `client:only` React island.
  tldraw with its UI hidden, three item kinds (`shapes.tsx`): note (title, body,
  `[ ]` / `[x]` checklist lines), message (large serif line, optional date to
  resurface) and image (tldraw's image shape, alt text shown as caption).
  Visibility is `shape.meta.public`. Shortcuts: N note, M message, I image,
  V select, H pan, Shift+1 fit; tldraw's own undo, delete and select-all work.
- **Saving**: the tldraw document snapshot is saved to D1 about a second after
  each change, with a revision number so two tabs cannot overwrite each other
  (the second gets "Changed elsewhere, reload"). A copy is kept in localStorage,
  used only when the API cannot be reached.
- **Public slice**: on each save the browser sends the public items
  (`model.ts` `publicItemsFrom`); the Worker re-validates them (`api/src/bulletin.rs`
  `sanitize_items`) before `/bulletin/` renders them.
- **Images**: uploaded to R2 at `bulletin/<random>.<ext>` through
  `POST /api/bulletin/me/media` (JPEG, PNG, WebP, GIF, AVIF; 15 MB max) and served
  from `/api/bulletin/media/<key>`. Private images answer 404 to anyone but the owner.
- **Today**: when the board opens, one message is shown: the one dated today,
  otherwise a steady pick for the day. Dismissed until tomorrow.

## API (Rust Worker, `api/src/bulletin.rs`)

| Route | Who |
| --- | --- |
| `GET /api/bulletin/public` | Anyone; cached 60 s |
| `GET /api/bulletin/me`, `PUT /api/bulletin/me` | Owner |
| `POST /api/bulletin/me/media` | Owner |
| `GET /api/bulletin/media/:key` | Anyone if public, else owner |

Owner checks live in `api/src/access.rs`: the Cloudflare Access JWT (header or
`CF_Authorization` cookie) is verified against the team's signing keys, audience,
issuer, expiry and `OWNER_EMAIL`. The header alone is never trusted.

## One-time setup (Cale)

1. **Cloudflare Access**: Zero Trust → Access → Applications → Add a self-hosted
   application for `calenirwin.com` with two paths, `bulletin/me` and
   `api/bulletin/me`, and a policy allowing only your email. Copy the
   application's **AUD tag** and your team domain (`<team>.cloudflareaccess.com`).
2. Put them in `wrangler.jsonc` → `vars`: `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`,
   `OWNER_EMAIL` (none are secrets; the AUD tag only identifies the app).
3. **D1 and R2**: the Cloudflare deploy workflow creates the `calenirwin` database and
   `calenirwin-media` bucket, and applies the schema. R2 must be enabled on the account
   (dashboard → R2, free tier); without it the deploy skips the bucket and image uploads stay off.
4. **tldraw licence**: tldraw needs a licence key in production or the editor
   hides itself after a few seconds. Apply for the free hobby licence at
   https://tldraw.dev/pricing and add the key as the GitHub Actions secret
   `PUBLIC_TLDRAW_LICENSE_KEY` (it is embedded in the page, as tldraw intends).
   The hobby licence shows a small "made with tldraw" mark.

## Local development

```sh
npm run build
echo 'ACCESS_DEV_BYPASS=true' > .dev.vars       # owner access on localhost only
npx wrangler d1 migrations apply DB --local
npx wrangler dev                               # http://127.0.0.1:8787/bulletin/me/
```

`ACCESS_DEV_BYPASS` is ignored unless the request host is `localhost` or
`127.0.0.1`. Rust unit tests: `cd api && cargo test`.
