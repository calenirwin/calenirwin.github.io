# Site chat assistant

A small chat panel on every page ("Ask about Calen") that answers questions about
Calen from the published About, CV and Home content, emails Calen on a visitor's
behalf, and books calls on his Google Calendar.

- Widget: `src/components/ChatAssistant.tsx`, a React island loaded `client:idle` in
  `Base.astro` and persisted across page transitions. It asks `GET /api/chat/config`
  first and renders nothing when the API is missing (GitHub Pages, static previews)
  or not configured, so pages still work without it or without JavaScript.
- API: `api/src/chat.rs` and `api/src/chat/` in the Rust Worker. Model calls go to the
  Claude Messages API (`claude-haiku-5-5`, effort `low`, at most 4 tool rounds).

## Safeguards

| Layer | Default | Where |
| --- | --- | --- |
| Turnstile (invisible unless needed) before a 1 hour signed, HttpOnly session cookie | always | `security.rs` |
| Same-origin check on every POST | always | `security.rs` |
| Burst limit per IP | 8 messages / minute | `ratelimits` in `wrangler.jsonc` |
| Messages per IP per day | 60 | `CHAT_MESSAGES_PER_IP_PER_DAY` |
| New sessions per IP per day | 12 | `CHAT_SESSIONS_PER_IP_PER_DAY` |
| Emails | 2 per IP, 20 total per day | `CHAT_EMAILS_PER_IP_PER_DAY`, `CHAT_EMAILS_PER_DAY` |
| Bookings | 1 per IP, 4 total per day | `CHAT_BOOKINGS_PER_IP_PER_DAY`, `CHAT_BOOKINGS_PER_DAY` |
| Hard daily spend cap (UTC day) | $1.00 | `CHAT_DAILY_BUDGET_USD` |
| Input size | 2,000 characters per message, 30 messages | `chat.rs` |

The spend cap is exact: before each model call the Worker reserves the worst-case
cost (all `max_tokens` used) in the `ChatBudget` Durable Object and settles it with
the real usage afterwards, so concurrent requests can never overshoot. IPs are only
stored as salted hashes, and all counters are wiped at midnight UTC. Email can only
go to the `CALE_EMAIL` secret, which must be a verified Email Routing destination.
Bookings are re-checked against live free/busy right before the event is created.

At Haiku 5.5 prices ($0.10 / $0.50 per million tokens) a typical turn costs about
$0.0003 to $0.0008, so the $1 cap is roughly 1,500 to 3,000 replies a day.

## Setup

Set secrets with `npx wrangler secret put NAME` (or in the Cloudflare dashboard under
Workers > calenirwin > Settings > Variables and secrets). Preview versions use the
same secrets. The chat stays hidden until the first four are set.

| Secret | What it is |
| --- | --- |
| `ANTHROPIC_API_KEY` | A key from console.anthropic.com. Also set a monthly spend limit there as a second net. |
| `TURNSTILE_SITE_KEY` | Cloudflare dashboard > Turnstile > Add widget (Managed or Invisible), hostnames `calenirwin.com` and `calen-irwin.workers.dev`. The site key is public, so it may be a plain variable instead. |
| `TURNSTILE_SECRET_KEY` | The same widget's secret key. |
| `CHAT_SESSION_SECRET` | Created automatically by the Cloudflare deploy workflow the first time (random, never printed). Delete it to rotate. |
| `CALE_EMAIL` | Enables the email tool. Must be a verified destination address in Email Routing. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` | Enable booking (all three). |

**Email**: enable Email Routing on the `calenirwin.com` zone in Cloudflare, verify
`CALE_EMAIL` as a destination, and keep `CHAT_EMAIL_FROM` (`assistant@calenirwin.com`)
on that domain. This needs the domain's DNS on Cloudflare.

**Google Calendar**: in Google Cloud, create a project, enable the Google Calendar
API, configure the OAuth consent screen and **publish it to Production** (refresh
tokens from a "Testing" app expire after 7 days), and create an OAuth client of type
Web application with `https://developers.google.com/oauthplayground` as a redirect
URI. In the OAuth Playground, use your own client credentials, authorize the scopes
`https://www.googleapis.com/auth/calendar.events` and
`https://www.googleapis.com/auth/calendar.freebusy` with Calen's account, and
exchange the code for a refresh token. Bookings create a Google Meet link and email
the visitor an invite; Calen also gets an email for each booking when email is set up.

**Booking hours** are plain variables in `wrangler.jsonc`: `BOOKING_TIMEZONE`
(`America/Toronto`), `BOOKING_HOURS` (`10-16`), `BOOKING_DAYS`
(`mon,tue,wed,thu,fri`), `BOOKING_NOTICE_HOURS` (`12`) and `GOOGLE_CALENDAR_ID`
(`primary`).

## Local development

```sh
cp api/.dev.vars.example .dev.vars   # Turnstile test keys; add ANTHROPIC_API_KEY
npm run build && npx wrangler dev    # site + API on http://127.0.0.1:8787
npm run dev                          # optional: Astro dev server, proxies /api to 8787
cd api && cargo test                 # unit tests for sessions, slots, MIME, budget, history
```

The Rust toolchain needs the `wasm32-unknown-unknown` target; wrangler installs
`worker-build` on first build.
