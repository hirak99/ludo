import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import { statsPage } from '../server/admin'
import { Metrics } from '../server/metrics'

it('lists recent statistics and escapes stored text', () => {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE rooms (id TEXT, creator TEXT, snapshot TEXT)')
  db.prepare('INSERT INTO rooms VALUES (?,?,?)').run('a', 'ip', '{"started":true}')
  const now = new Date('2026-12-28T10:00:00Z')
  const metrics = new Metrics(db, () => ({ country: 'FI', city: '<script>' }))
  metrics.visitor('192.0.2.1', now)
  const page = statsPage(db, 7, now)
  expect(page).toContain('1 rooms, 1 playing')
  expect(page).toContain('<td>2026-12-28</td><td>1</td>')
  expect(page).toContain('&lt;script&gt;')
  expect(page).not.toContain('<script>')
  expect(statsPage(db, 7, new Date('2027-02-01T00:00:00Z'))).not.toContain('2026-12-28')
})
