import { DatabaseSync } from 'node:sqlite'

// The server only listens on loopback. The proxy asks for the password.
type Row = Record<string, unknown>

const escapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
}
const escape = (v: unknown) => String(v ?? '–').replace(/[&<>"]/g, (c) => escapes[c])

function table(title: string, headings: string[], rows: Row[]) {
  const cells = (tag: string, values: unknown[]) =>
    `<tr>${values.map((v) => `<${tag}>${escape(v)}</${tag}>`).join('')}</tr>`
  const body = rows.length
    ? `<div><table>${cells('th', headings)}${rows.map((r) => cells('td', Object.values(r))).join('')}</table></div>`
    : '<p>Nothing yet.</p>'
  return `<section><h2>${title}</h2>${body}</section>`
}

function openRooms(db: DatabaseSync, now: number) {
  const ago = (t: number) => `${Math.floor((now - t) / 60000)}m`
  return db
    .prepare('SELECT snapshot FROM rooms')
    .all()
    .map((r) => JSON.parse(String(r.snapshot)))
    .sort((a, b) => b.activity - a.activity)
    .map((r) => ({
      state: r.started ? 'playing' : 'lobby',
      age: ago(r.created),
      idle: ago(r.activity),
      players: Object.entries(r.labels)
        .map(([seat, name]) => (seat in r.away ? `${name} (away)` : name))
        .join(', '),
    }))
}

export function statsPage(db: DatabaseSync, days: number, connections: number, now = new Date()) {
  const since = new Date(now.getTime() - (days - 1) * 86400000).toISOString().slice(0, 10)
  const all = (sql: string) => db.prepare(sql).all(since) as Row[]
  const day = "date(created / 1000, 'unixepoch')"
  const open = openRooms(db, now.getTime())
  const ranges = [7, 30, 90, 365]
    .map((n) => (n === days ? `<b>${n} days</b>` : `<a href="?days=${n}">${n} days</a>`))
    .join(' ')
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ludo statistics</title>
<style>
body{font:15px/1.4 system-ui,sans-serif;background:#f4f0e6;color:#192f43;max-width:900px;margin:0 auto;padding:16px}
h1,h2{font-family:Georgia,serif;margin:0 0 8px}h2{font-size:18px}a{color:#3475c9}
section{background:#fffcf4;border-radius:14px;padding:14px;margin-top:14px}section div{overflow-x:auto}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:5px 14px 5px 0;white-space:nowrap}
th{color:#56636f;font-size:13px}td{border-top:1px solid #192f4318}p{margin:6px 0;color:#56636f}
</style>
<h1>Ludo statistics</h1>
<p>Connections: ${connections}. Days are in UTC.</p>
${table('Open rooms', ['State', 'Age', 'Idle', 'Players'], open)}
<p>${ranges}</p>
${table(
  'Online rooms',
  ['Day', 'Rooms', 'Started', 'Finished', 'Abandoned', 'Timed out', 'Avg min', 'Humans', 'CPUs', 'Watching'],
  all(`SELECT ${day} AS day, COUNT(*), COUNT(started), SUM(outcome IS 'finished'),
    SUM(outcome IS 'abandoned'), SUM(outcome IS 'timed out'),
    ROUND(AVG(CASE WHEN outcome = 'finished' THEN (ended - started) / 60000.0 END), 1),
    ROUND(AVG(humans), 1), ROUND(AVG(computers), 1), MAX(spectators)
    FROM games WHERE ${day} >= ? GROUP BY 1 ORDER BY 1 DESC`),
)}
${table(
  'Visitors',
  ['Day', 'Distinct addresses'],
  all('SELECT day, COUNT(*) FROM visitors WHERE day >= ? GROUP BY day ORDER BY day DESC'),
)}
${table(
  'Places',
  ['Country', 'City', 'Visits'],
  all(`SELECT country, NULLIF(city, ''), SUM(visitors) FROM places WHERE day >= ?
    GROUP BY country, city ORDER BY 3 DESC, 1 LIMIT 50`),
)}
${table(
  'Variants started',
  ['Style', 'Type', 'Games'],
  all(`SELECT style, type, COUNT(*) FROM games WHERE started IS NOT NULL AND ${day} >= ?
    GROUP BY style, type ORDER BY 3 DESC`),
)}
<p>A visitor is one address per day. Places: IP geolocation by <a href="https://db-ip.com">DB-IP</a>.</p>
</html>`
}

export function readStats(path: string, days: number, connections: number) {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    return statsPage(db, days, connections)
  } finally {
    db.close()
  }
}
