#!/bin/bash
# Live rooms, then usage history. Read-only. On the server:  sudo bash /opt/ludo/current/stats.sh [days]
# From a checkout:  ssh arnab@SERVER sudo bash -s < deploy/stats.sh
if [[ -n ${BASH_SOURCE[0]:-} && ${BASH_SOURCE[0]} != "$0" ]]; then
  echo "Don't source this. Run: sudo bash ${BASH_SOURCE[0]}" >&2
  return 1
fi
set -euo pipefail
if ((EUID)); then exec sudo bash "$0" "$@"; fi
echo "Service:     $(systemctl is-active ludo || true)"
echo "Connections: $(ss -Htn state established '( sport = :8787 )' | wc -l)"
python3 -I - "${1:-14}" "${LUDO_DB:-/var/lib/ludo/rooms.sqlite}" <<'PY'
import json, sqlite3, sys, time
days, path = int(sys.argv[1]), sys.argv[2]
db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
since = f"date('now', '-{days - 1} days')"

def table(title, query):
    cursor = db.execute(query)
    rows = [[d[0] for d in cursor.description]] + [["-" if v is None else str(v) for v in r] for r in cursor]
    widths = [max(map(len, column)) for column in zip(*rows)]
    print(f"\n{title}")
    for row in rows:
        print("  ".join(v.ljust(w) for v, w in zip(row, widths)))

rooms = [json.loads(row[0]) for row in db.execute("SELECT snapshot FROM rooms")]
now = time.time() * 1000
ago = lambda t: f"{int((now - t) / 60000)}m"
print(f"Rooms:       {len(rooms)}")
if rooms:
    print(f"\n{'state':8} {'age':>6} {'idle':>6}  players (* = away)")
for r in sorted(rooms, key=lambda r: r["activity"], reverse=True):
    players = ", ".join(
        ascii(name)[1:-1] + ("*" if seat in r["away"] else "") for seat, name in r["labels"].items()
    )
    state = "playing" if r["started"] else "lobby"
    print(f"{state:8} {ago(r['created']):>6} {ago(r['activity']):>6}  {players}")

table(f"Online rooms by day created (UTC, last {days} days)", f"""
    SELECT date(created / 1000, 'unixepoch') AS day, COUNT(*) AS rooms, COUNT(started) AS started,
      SUM(outcome IS 'finished') AS finished, SUM(outcome IS 'abandoned') AS abandoned,
      SUM(outcome IS 'timed out') AS timed_out,
      ROUND(AVG(CASE WHEN outcome = 'finished' THEN (ended - started) / 60000.0 END), 1) AS avg_minutes,
      ROUND(AVG(humans), 1) AS humans, ROUND(AVG(computers), 1) AS computers, MAX(spectators) AS max_watching
    FROM games WHERE day >= {since} GROUP BY day ORDER BY day""")
table("Variants started", f"""
    SELECT style, type, COUNT(*) AS games FROM games
    WHERE started IS NOT NULL AND date(created / 1000, 'unixepoch') >= {since}
    GROUP BY style, type ORDER BY games DESC""")
table("Distinct visitor addresses per day", f"""
    SELECT day, COUNT(*) AS visitors FROM visitors WHERE day >= {since} GROUP BY day ORDER BY day""")
if db.execute("SELECT 1 FROM sqlite_master WHERE name = 'places'").fetchone():
    table(f"Where visitors were (last {days} days, one per address per day)", f"""
        SELECT country, CASE city WHEN '' THEN '?' ELSE city END AS city, SUM(visitors) AS visitors
        FROM places WHERE day >= {since} GROUP BY country, city ORDER BY visitors DESC, country LIMIT 30""")
    print("IP geolocation by DB-IP (https://db-ip.com)")
table("Distinct visitor addresses per month", """
    SELECT substr(day, 1, 7) AS month, COUNT(DISTINCT hash) AS visitors FROM visitors
    GROUP BY month ORDER BY month""")
PY
