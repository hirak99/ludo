#!/bin/bash
# Run from a reviewed checkout. Default is a local build and manifest only.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $# != 0 && ( $# != 2 || $1 != --apply || ! $2 =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.@-]*$ ) ]]; then
  echo 'Usage: bash deploy/release.sh [--apply user@host]' >&2
  exit 2
fi
npm test
npm run build
npm run build:server
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
# Only these regular files cross the deployment boundary. No checkout recursion.
files=(build/server.cjs deploy/ludo.service deploy/status.sh deploy/stats.sh deploy/geoip.sh deploy/admin.sh node_modules/ws/LICENSE Copying.txt)
[[ -f node_modules/mmdb-lib/LICENSE ]]
install -m 644 node_modules/mmdb-lib/LICENSE "$stage/LICENSE.mmdb-lib"
for file in "${files[@]}"; do
  [[ -f $file && ! -L $file ]] || exit 1
  install -m 644 "$file" "$stage/"
done
cd "$stage"
sha256sum server.cjs ludo.service status.sh stats.sh geoip.sh admin.sh LICENSE.mmdb-lib LICENSE Copying.txt > SHA256SUMS
sha256sum -c SHA256SUMS
release=$(sha256sum SHA256SUMS | cut -d' ' -f1)
echo "Release $release"
if [[ $# == 0 ]]; then exit 0; fi

# The target account needs non-interactive sudo. Never forward the local agent.
ssh_opts=(-o BatchMode=yes -o StrictHostKeyChecking=yes -o ForwardAgent=no -o ClearAllForwardings=yes -o ControlPath=none)
tar -cf - server.cjs ludo.service status.sh stats.sh geoip.sh admin.sh LICENSE.mmdb-lib LICENSE Copying.txt SHA256SUMS | ssh "${ssh_opts[@]}" "$2" "sudo -n bash -ec '
  test -x /opt/ludo/runtime/node
  test -s /etc/ludo/server.env
  cd /opt/ludo/releases
  tmp=\$(mktemp -d)
  trap \"rm -rf -- \$tmp\" EXIT
  tar --no-same-owner -xf - -C \"\$tmp\"
  (cd \"\$tmp\" && echo \"$release  SHA256SUMS\" | sha256sum -c - && sha256sum -c SHA256SUMS)
  if ! test -d $release; then
    chmod 755 \"\$tmp\"
    mv \"\$tmp\" $release
  fi
'"
ssh "${ssh_opts[@]}" "$2" "sudo -n bash -s -- $release" <<'REMOTE'
set -euo pipefail
cd /opt/ludo
previous=$(readlink current || true)
activate() {
  (cd "$1" && sha256sum -c SHA256SUMS)
  ln -sfn "$1" .current-next
  mv -Tf .current-next current
  install -m 644 current/ludo.service /etc/systemd/system/ludo.service
  systemctl daemon-reload
  systemctl enable ludo.service
  systemctl restart ludo.service
  curl --retry 5 --retry-connrefused --retry-delay 1 --max-time 2 -fsS http://127.0.0.1:8787/health
}
# For releases with a compatible SQLite schema. Back up before migrations.
rollback() {
  trap - ERR
  echo 'Activation failed' >&2
  if [[ -n $previous ]]; then activate "$previous"; else systemctl disable --now ludo.service; fi
  exit 1
}
set -E
trap rollback ERR
activate "releases/$1"
trap - ERR
echo "Running $1 (previous: ${previous:-none})"
REMOTE
