#!/bin/bash
# Downloads or refreshes the DB-IP City Lite database (CC BY 4.0, https://db-ip.com).
# On the server:  sudo bash /opt/ludo/current/geoip.sh
if [[ -n ${BASH_SOURCE[0]:-} && ${BASH_SOURCE[0]} != "$0" ]]; then
  echo "Don't source this. Run: sudo bash ${BASH_SOURCE[0]}" >&2
  return 1
fi
set -euo pipefail
if ((EUID)); then exec sudo bash "$0"; fi
dir=/var/lib/ludo
tmp=$(mktemp "$dir/geoip.XXXXXX")
trap 'rm -f -- "$tmp"' EXIT
# A new month's file can appear late, so fall back to the previous one.
for month in "$(date -u +%Y-%m)" "$(date -u -d "$(date -u +%Y-%m-15) -1 month" +%Y-%m)"; do
  url=https://download.db-ip.com/free/dbip-city-lite-$month.mmdb.gz
  if curl -fsS --proto '=https' --max-time 600 "$url" | gunzip > "$tmp" && grep -qa 'MaxMind.com' "$tmp"; then
    chmod 644 "$tmp"
    mv -f "$tmp" "$dir/geoip.mmdb"
    echo "Installed DB-IP City Lite $month"
    exit 0
  fi
done
echo 'Download failed; the previous database, if any, is unchanged.' >&2
exit 1
