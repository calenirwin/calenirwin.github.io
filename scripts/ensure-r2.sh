#!/usr/bin/env bash
# Makes sure the R2 media bucket exists before a Cloudflare deploy or preview.
# If R2 is not enabled on the account yet, drops the MEDIA binding from this
# checkout's wrangler.jsonc so everything else still deploys; Bulletin image
# uploads stay off until R2 is turned on (docs/SETUP.md).
set -uo pipefail
bucket=calenirwin-media
npx wrangler r2 bucket info "$bucket" >/dev/null 2>&1 && exit 0
if npx wrangler r2 bucket create "$bucket"; then exit 0; fi
sed -i '/"r2_buckets"/d' wrangler.jsonc
msg="R2 is not available on this Cloudflare account, so this deploy has no MEDIA bucket. Bulletin image uploads are off until R2 is enabled (dashboard → R2)."
echo "::warning::$msg"
[ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "$msg" >> "$GITHUB_STEP_SUMMARY"
exit 0
