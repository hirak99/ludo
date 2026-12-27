#!/bin/bash
# Run as root on a Linux x86-64 VPS. Install only the private Ludo runtime.
set -euo pipefail
[[ $(uname -m) == x86_64 && $EUID == 0 ]]
version=v24.24.0
# https://nodejs.org/dist/v24.24.0/SHASUMS256.txt
sha=e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17
name=node-$version-linux-x64
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
curl --proto '=https' -fsS --max-time 120 "https://nodejs.org/dist/$version/$name.tar.xz" -o node.tar.xz
printf '%s  node.tar.xz\n' "$sha" | sha256sum -c -
tar --no-same-owner -xJf node.tar.xz "$name/bin/node" "$name/LICENSE"
"$name/bin/node" -e "require('node:sqlite'); console.log(process.version)"
install -d -m 755 /opt/ludo /opt/ludo/releases "/opt/ludo/$name"
install -m 755 "$name/bin/node" "/opt/ludo/$name/node"
install -m 644 "$name/LICENSE" "/opt/ludo/$name/LICENSE"
ln -sfn "$name" /opt/ludo/runtime
