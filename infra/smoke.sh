#!/usr/bin/env bash
# After a release: the app answers, and each given site serves its own home page.
#   infra/smoke.sh https://alumni-xyz.run.app https://stg-bay.example.org https://stg-med.example.org
set -euo pipefail
service_url="${1:?usage: smoke.sh <service-url> [site-url...]}"
shift
curl --fail --silent --show-error --max-time 30 "$service_url/api/health" | grep -q '"ok":true'
echo "ok  $service_url/api/health"
for site in "$@"; do
  body="$(curl --fail --silent --show-error --max-time 30 "$site/")"
  echo "$body" | grep -qE "未找到站点|Site not found" && { echo "FAIL $site: address is not mapped to a chapter"; exit 1; }
  curl --fail --silent --max-time 30 "$site/signin" | grep -q "<form" || { echo "FAIL $site: sign-in page"; exit 1; }
  echo "ok  $site"
done
