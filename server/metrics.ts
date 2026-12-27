import { createHash, createHmac, randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Room } from './room'
import type { Place } from './geo'

// One row per room, kept after the room is deleted. No names, invite IDs or addresses.
export class Metrics {
  constructor(
    private db: DatabaseSync,
    private locate?: (ip: string) => Place | undefined,
  ) {
    db.exec(`CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY, created INTEGER NOT NULL, started INTEGER, ended INTEGER, outcome TEXT,
      humans INTEGER, computers INTEGER, spectators INTEGER NOT NULL DEFAULT 0, style TEXT, type TEXT
    ); CREATE TABLE IF NOT EXISTS visitors(day TEXT NOT NULL, hash TEXT NOT NULL, PRIMARY KEY(day, hash));
    CREATE TABLE IF NOT EXISTS visitor_keys(month TEXT PRIMARY KEY, key BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS places(
      day TEXT NOT NULL, country TEXT NOT NULL, city TEXT NOT NULL, visitors INTEGER NOT NULL,
      PRIMARY KEY(day, country, city)
    );`)
  }
  // The room ID is the invitation secret, so only its digest is kept.
  private key(room: Room) {
    return createHash('sha256').update(room.id).digest('hex')
  }
  record(room: Room) {
    const id = this.key(room)
    const s = room.summary()
    this.db.prepare('INSERT OR IGNORE INTO games(id,created) VALUES (?,?)').run(id, s.created)
    if (s.started)
      this.db
        .prepare(
          'UPDATE games SET started=?,humans=?,computers=?,style=?,type=? WHERE id=? AND started IS NULL',
        )
        .run(s.activity, s.humans, s.computers, s.style, s.type, id)
    if (s.finished) this.end(id, s.activity, 'finished')
  }
  expired(room: Room) {
    this.record(room)
    const s = room.summary()
    const outcome = !s.started ? 'never started' : s.abandoned ? 'abandoned' : 'timed out'
    this.end(this.key(room), s.activity, outcome)
  }
  private end(id: string, time: number, outcome: string) {
    this.db
      .prepare('UPDATE games SET ended=?,outcome=? WHERE id=? AND outcome IS NULL')
      .run(time, outcome, id)
  }
  spectators(room: Room, count: number) {
    this.db.prepare('UPDATE games SET spectators=MAX(spectators,?) WHERE id=?').run(count, this.key(room))
  }
  // Counts distinct addresses within a month. Dropping old keys leaves past hashes untraceable.
  visitor(ip: string, now = new Date()) {
    const day = now.toISOString().slice(0, 10)
    const month = day.slice(0, 7)
    this.db.prepare('DELETE FROM visitor_keys WHERE month<>?').run(month)
    this.db.prepare('INSERT OR IGNORE INTO visitor_keys VALUES (?,?)').run(month, randomBytes(32))
    const { key } = this.db.prepare('SELECT key FROM visitor_keys WHERE month=?').get(month)!
    const hash = createHmac('sha256', key as Uint8Array).update(ip).digest('hex')
    const { changes } = this.db.prepare('INSERT OR IGNORE INTO visitors VALUES (?,?)').run(day, hash)
    // Places are daily totals, not linked to a visitor hash or a game.
    const place = changes ? this.locate?.(ip) : undefined
    if (place)
      this.db
        .prepare('INSERT INTO places VALUES (?,?,?,1) ON CONFLICT DO UPDATE SET visitors=visitors+1')
        .run(day, place.country, place.city)
  }
}
