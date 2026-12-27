import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import { Metrics } from '../server/metrics'
import { Room } from '../server/room'
import { defaults } from '../src/engine/types'

function room() {
  const config = { ...defaults, players: [1, 2, 1, 0] }
  const room = new Room({ type: 'create', config, seat: 0, name: 'Secret Name', delay: 650 })
  room.join(0, 'Secret Name')
  return room
}

it('keeps one anonymous row per room and records how it ended', () => {
  const db = new DatabaseSync(':memory:')
  const metrics = new Metrics(db)
  const waiting = room()
  metrics.record(waiting)
  metrics.expired(waiting)
  const game = room()
  game.join(2, 'Guest')
  metrics.record(game)
  game.act(0, { type: 'start', revision: game.revision, vacant: {} })
  metrics.record(game)
  metrics.spectators(game, 2)
  metrics.spectators(game, 1)
  game.disconnect(0)
  game.disconnect(2)
  metrics.expired(game)
  const rows = db.prepare('SELECT * FROM games ORDER BY started').all()
  expect(rows.map((r) => r.outcome)).toEqual(['never started', 'abandoned'])
  expect(rows[1]).toMatchObject({
    humans: 2,
    computers: 1,
    spectators: 2,
    style: 'individual',
    type: 'classic',
  })
  expect(JSON.stringify(rows)).not.toContain(game.id)
  expect(JSON.stringify(rows)).not.toContain('Secret')
})

it('counts addresses without storing them and discards the previous key each month', () => {
  const db = new DatabaseSync(':memory:')
  const metrics = new Metrics(db)
  const december = new Date('2026-12-28T10:00:00Z')
  metrics.visitor('192.0.2.1', december)
  metrics.visitor('192.0.2.1', december)
  metrics.visitor('192.0.2.2', december)
  metrics.visitor('192.0.2.1', new Date('2027-01-01T10:00:00Z'))
  const hashes = db.prepare('SELECT hash FROM visitors ORDER BY day').all()
  expect(hashes).toHaveLength(3)
  expect(new Set(hashes.map((r) => r.hash)).size).toBe(3)
  expect(JSON.stringify(hashes)).not.toContain('192.0.2')
  expect(db.prepare('SELECT month FROM visitor_keys').all()).toEqual([{ month: '2027-01' }])
})

it('adds one place per new address per day, unlinked to the address', () => {
  const db = new DatabaseSync(':memory:')
  const metrics = new Metrics(db, () => ({ country: 'FI', city: 'Helsinki' }))
  const day = new Date('2026-12-28T10:00:00Z')
  metrics.visitor('192.0.2.1', day)
  metrics.visitor('192.0.2.1', day)
  metrics.visitor('192.0.2.2', day)
  expect(db.prepare('SELECT * FROM places').all()).toEqual([
    { day: '2026-12-28', country: 'FI', city: 'Helsinki', visitors: 2 },
  ])
})
