# Setup checklist

Every key the site uses, where it goes, and what it switches on. Each app works without
its keys and shows a resting state instead. Details are in docs/CHAT.md, docs/BULLETIN.md and
docs/IMAGERY.md.

There are two places for keys:

- **GitHub secrets**: github.com/calenirwin/calenirwin.github.io → Settings → Secrets and
  variables → Actions → New repository secret. These are used at build time.
- **Worker secrets**: dash.cloudflare.com → Workers & Pages → `calenirwin` → Settings →
  Variables and Secrets → Add (type: Secret). These are used at run time. A deploy
  keeps them.

## Done

| Key | Where | Switches on |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | GitHub secret | Cloudflare deploys and PR previews. The token needs Workers Scripts, D1 and R2 edit. |
| R2 (dashboard → R2) | Cloudflare account | Bulletin image uploads. Enabled Dec 2026; the deploy creates the `calenirwin-media` bucket. |
| `PUBLIC_TLDRAW_LICENSE_KEY` | GitHub secret | The private Bulletin editor in production |
| `UNSPLASH_ACCESS_KEY` | GitHub secret | Real photos in the image world. The Resolve image world workflow runs by itself on PRs that change the imagery manifest. |

## Chat (needed to switch it on)

1. **`ANTHROPIC_API_KEY`** (Worker secret). Create it at console.anthropic.com → API keys,
   and set a monthly spend limit there too.
2. **Turnstile widget**: dash.cloudflare.com → Turnstile → Add widget, mode Managed,
   hostnames `calenirwin.com` and `calen-irwin.workers.dev`. Then add:
   - **`TURNSTILE_SITE_KEY`** (Worker secret, or a plain variable since it is public)
   - **`TURNSTILE_SECRET_KEY`** (Worker secret)
3. **`CHAT_SESSION_SECRET`**: nothing to do. The Cloudflare deploy creates a random one the
   first time and never prints it.

Once the Anthropic and Turnstile keys are set, the chat appears on the Cloudflare site
(calenirwin.calen-irwin.workers.dev) and the Studio card shows "Online now".

## Optional chat tools

4. **Booking calls**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`
   (Worker secrets). The Google Cloud and OAuth Playground steps are in docs/CHAT.md under
   "Google Calendar".
5. **Emailing Calen**: `CALE_EMAIL` (Worker secret), plus Email Routing on the
   `calenirwin.com` zone. This needs the domain's DNS on Cloudflare, so it waits for
   the move.

## After the domain moves to Cloudflare

These need `calenirwin.com` served by Cloudflare. Moving the DNS is a separate decision.

6. **Bulletin sign-in (Zero Trust)**: Zero Trust → Access → Applications → Add →
   Self-hosted, domain `calenirwin.com`, paths `bulletin/me` and `api/bulletin/me`,
   and a policy allowing only your email. Copy the AUD tag and the team domain
   (`<team>.cloudflareaccess.com`) into `wrangler.jsonc` → `vars`: `ACCESS_TEAM_DOMAIN`,
   `ACCESS_AUD`, `OWNER_EMAIL`. Until then, `/bulletin/me/` stays locked: the API
   refuses every write without a valid Access token.
7. **Email Routing** for step 5.
