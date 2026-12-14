#!/usr/bin/env bash
# Stand-in for CitySprint until M4: sends a signed tracking update for a parcel, as the courier would.
# Usage: scripts/courier-update.sh <courier reference> <collected|out_for_delivery|delivered|failed>
# The signing secret is read from Supabase Vault (courier_webhook_secret) and never printed.
set -euo pipefail
cd "$(dirname "$0")/.."

reference="${1:?Give the courier reference of the parcel, for example CS1234567890}"
stage="${2:?Give a stage: collected, out_for_delivery, delivered or failed}"
url=$(grep -E '^EXPO_PUBLIC_SUPABASE_URL=' .env.local | cut -d= -f2-)

query=$(mktemp)
trap 'rm -f "$query"' EXIT
echo "select decrypted_secret as s from vault.decrypted_secrets where name = 'courier_webhook_secret';" > "$query"
read_secret='import sys, json
text = sys.stdin.read()
rows = json.loads(text[text.index("{"):text.rindex("}") + 1])["rows"]
print(rows[0]["s"] if rows else "")'
secret=$(npx supabase db query --remote --yes -f "$query" < /dev/null 2>/dev/null | python3 -c "$read_secret")
if [ -z "$secret" ]; then
  echo "Couldn't read the courier secret from Supabase Vault." >&2
  exit 1
fi

body=$(printf '{"event_id":"standin-%s","reference":"%s","stage":"%s","occurred_at":"%s"}' \
  "$(uuidgen | tr 'A-Z' 'a-z')" "$reference" "$stage" "$(date -u +%Y-%m-%dT%H:%M:%SZ)")
signature=$(printf '%s' "$body" | openssl dgst -sha256 -hmac "$secret" -hex | sed 's/^.*= //')
curl -sS -X POST "$url/functions/v1/courier-updates" -H "Content-Type: application/json" -H "x-courier-signature: $signature" -d "$body"
echo
