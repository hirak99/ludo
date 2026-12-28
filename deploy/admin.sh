#!/bin/bash
# Sets or changes the statistics page password. On the server:  sudo bash /opt/ludo/current/admin.sh
if [[ -n ${BASH_SOURCE[0]:-} && ${BASH_SOURCE[0]} != "$0" ]]; then
  echo "Don't source this. Run: sudo bash ${BASH_SOURCE[0]}" >&2
  return 1
fi
set -euo pipefail
if ((EUID)); then exec sudo bash "$0"; fi
config=/etc/caddy/Caddyfile
snippet=/etc/caddy/ludo-admin.caddy
[[ -t 0 ]] || { echo 'Run this from an interactive terminal (ssh -t).' >&2; exit 1; }
read -rsp 'New password for user "admin" (16+ characters): ' password; echo
read -rsp 'Again: ' again; echo
[[ $password == "$again" ]] || { echo 'Passwords differ.' >&2; exit 1; }
((${#password} >= 16 && ${#password} <= 72)) || { echo 'Use 16 to 72 characters.' >&2; exit 1; }
# Passed on stdin, so it never appears in the process list.
hash=$(caddy hash-password <<<"$password")
unset password again

backup=$(mktemp -d)
cp -p "$config" "$backup/Caddyfile"
[[ ! -f $snippet ]] || cp -p "$snippet" "$backup/snippet"
restore() {
  cp -p "$backup/Caddyfile" "$config"
  if [[ -f $backup/snippet ]]; then cp -p "$backup/snippet" "$snippet"; else rm -f "$snippet"; fi
  echo 'Caddy rejected the change; previous configuration restored.' >&2
}
install -m 640 -o root -g caddy /dev/null "$snippet"
cat >"$snippet" <<EOF
handle /ludo/admin {
	basic_auth {
		admin $hash
	}
	rewrite * /admin?{query}
	reverse_proxy 127.0.0.1:8787
}
EOF
if ! grep -q "import $snippet" "$config"; then
  sed -i "s|^\(\s*\)handle /ludo/rooms {|\1import $snippet\n&|" "$config"
  grep -q "import $snippet" "$config" || { restore; exit 1; }
fi
if ! { caddy validate --adapter caddyfile --config "$config" >/dev/null 2>&1 && systemctl reload caddy; }; then
  restore
  exit 1
fi
rm -rf -- "$backup"
echo 'Done. Open https://hirak99.duckdns.org/ludo/admin and sign in as "admin".'
