#!/bin/bash
# Read-only. On the server:  sudo bash /opt/ludo/current/status.sh
# From a checkout:  ssh arnab@SERVER sudo bash -s < deploy/status.sh
set -euo pipefail
echo "Service:     $(systemctl is-active ludo || true)"
echo "Connections: $(ss -Htn state established '( sport = :8787 )' | wc -l)"
python3 -I - <<'PY'
import json, sqlite3, time
db = sqlite3.connect("file:/var/lib/ludo/rooms.sqlite?mode=ro", uri=True)
rooms = [json.loads(row[0]) for row in db.execute("SELECT snapshot FROM rooms")]
now = time.time() * 1000
ago = lambda t: f"{int((now - t) / 60000)}m"
print(f"Rooms:       {len(rooms)}\n")
if rooms:
    print(f"{'state':8} {'age':>6} {'idle':>6}  players (* = away)")
for r in sorted(rooms, key=lambda r: r["activity"], reverse=True):
    players = ", ".join(
        ascii(name)[1:-1] + ("*" if seat in r["away"] else "") for seat, name in r["labels"].items()
    )
    state = "playing" if r["started"] else "lobby"
    print(f"{state:8} {ago(r['created']):>6} {ago(r['activity']):>6}  {players}")
PY
