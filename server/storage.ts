import { DatabaseSync } from 'node:sqlite'
import { Room } from './room'
import { Metrics } from './metrics'
import { locator } from './geo'
import { dirname, join } from 'node:path'

// One SQLite transaction per room update, including the private die reservation.
export class Storage {
  private db: DatabaseSync
  private metrics: Metrics
  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec(`CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY, creator TEXT NOT NULL, snapshot TEXT NOT NULL
    ); CREATE TABLE IF NOT EXISTS creations(ip TEXT NOT NULL, time INTEGER NOT NULL);`)
    this.metrics = new Metrics(this.db, path === ':memory:' ? undefined : locator(join(dirname(path), 'geoip.mmdb')))
  }
  restore() {
    return this.db
      .prepare('SELECT creator,snapshot FROM rooms')
      .all()
      .map((row) => ({
        creator: String(row.creator),
        room: Room.restore(String(row.snapshot)),
      }))
  }
  save(room: Room, creator: string) {
    this.db.prepare('INSERT OR REPLACE INTO rooms VALUES (?,?,?)').run(room.id, creator, room.serialize())
    this.count((m) => m.record(room))
  }
  // Removes a room that has reached its expiry.
  remove(room: Room) {
    this.count((m) => m.expired(room))
    this.db.prepare('DELETE FROM rooms WHERE id=?').run(room.id)
  }
  // Statistics must never interrupt a game.
  count(update: (metrics: Metrics) => void) {
    try {
      update(this.metrics)
    } catch (err) {
      console.error('Failed to record statistics', err)
    }
  }
  prune() {
    this.db.prepare('DELETE FROM creations WHERE time <= ?').run(Date.now() - 600000)
  }
  allowCreation(ip: string) {
    this.prune()
    const count = this.db.prepare('SELECT COUNT(*) AS n FROM creations WHERE ip=?').get(ip)!
    if (Number(count.n) >= 30) return false
    this.db.prepare('INSERT INTO creations VALUES (?,?)').run(ip, Date.now())
    return true
  }
  close() {
    this.db.close()
  }
}
