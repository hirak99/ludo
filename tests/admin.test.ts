import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import { statsPage } from '../server/admin'
import { Metrics } from '../server/metrics'

it('lists recent statistics and escapes stored text', () => {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE rooms (id TEXT, creator TEXT, snapshot TEXT)')
  db.prepare('INSERT INTO rooms VALUES (?,?,?)').run(
    'a',
    'ip',
    JSON.stringify({
      started: true,
      created: Date.parse('2026-12-28T09:50:00Z'),
      activity: Date.parse('2026-12-28T09:58:00Z'),
      labels: { 0: 'Asha', 2: '<b>Ben' },
      away: { 2: 1 },
      credentials: { 0: 'secret-token' },
    }),
  )
  const now = new Date('2026-12-28T10:00:00Z')
  const metrics = new Metrics(db, () => ({ country: 'FI', city: '<script>' }))
  metrics.visitor('192.0.2.1', now)
  const page = statsPage(db, 7, 3, now)
  expect(page).toContain('Connections: 3')
  expect(page).toContain('<td>playing</td><td>10m</td><td>2m</td><td>Asha, &lt;b&gt;Ben (away)</td>')
  expect(page).not.toContain('secret-token')
  expect(page).toContain('<td>2026-12-28</td><td>1</td>')
  expect(page).toContain('&lt;script&gt;')
  expect(page).not.toContain('<script>')
  expect(statsPage(db, 7, 0, new Date('2027-02-01T00:00:00Z'))).not.toContain('2026-12-28')
})
