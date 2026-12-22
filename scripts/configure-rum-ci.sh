#!/usr/bin/env bash
# Bootstrap only the portfolio's public embed token. The API bearer token never leaves this step.
set -euo pipefail
if [[ "${PUBLIC_CF_WEB_ANALYTICS_ENABLED:-true}" == false ]]; then
  printf 'PUBLIC_CF_WEB_ANALYTICS_TOKEN=\n' >> "$GITHUB_ENV"
  echo 'Web Analytics disabled.'
  exit 0
fi
if [[ -n "${PUBLIC_CF_WEB_ANALYTICS_TOKEN:-}" ]]; then
  echo 'Using the configured public Web Analytics site token.'
  exit 0
fi
if [[ -z "${CLOUDFLARE_API_TOKEN:-}" || -z "${CLOUDFLARE_ACCOUNT_ID:-}" ]]; then
  echo 'Web Analytics account credentials unavailable; custom analytics may still work.'
  exit 0
fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
if node scripts/cloudflare-rum.mjs "$@" --write-public-token "$work/public-token"; then
  if [[ -s "$work/public-token" ]]; then
    # This is the public embed token, not a credential. Do not echo it to logs.
    printf 'PUBLIC_CF_WEB_ANALYTICS_TOKEN=%s\n' "$(cat "$work/public-token")" >> "$GITHUB_ENV"
    echo 'Web Analytics public site token prepared for build.'
  else
    echo 'No manual Web Analytics site found; custom analytics may still work.'
  fi
else
  echo 'Web Analytics setup unavailable with the existing scoped credential. Continuing without a beacon.'
fi
