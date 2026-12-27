import { afterEach, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defaults } from '../src/engine/types'
import { Room } from '../server/room'
import { Storage } from '../server/storage'

function create(doubles = false) {
  const config = {
    ...defaults,
    players: doubles ? [1, 1, 1, 1] : [1, 1, 0, 0],
    rules: { ...defaults.rules, doubles, partner: doubles ? 2 : 0 },
  }
  const room = new Room({ type: 'create', config, seat: 0, name: 'A', delay: 650 })
  const host = room.join(0, 'A'),
    guest = room.join(1, 'B')
  return { room, host, guest }
}
function start(room: Room) {
  room.act(0, { type: 'start', revision: room.revision, vacant: {} })
}
afterEach(() => {
  vi.useRealTimers()
})

it('debounces presence and transfers authority only to a connected human', () => {
  const { room, host, guest } = create()
  room.disconnect(0)
  const now = Date.now()
  expect(room.presence(now + 9000).offline).toEqual([])
  expect(room.presence(now + 10000).offline).toEqual([0])
  expect(room.succeed(now + 59000)).toBe(false)
  room.disconnect(1)
  expect(room.succeed(now + 61000)).toBe(false)
  room.reconnect(1)
  expect(room.succeed(now + 61000)).toBe(true)
  room.reconnect(0)
  expect(room.presence().offline).toEqual([])
  expect(room.seat(host)).toBe(0)
  expect(room.seat(guest)).toBe(1)
  expect(() => start(room)).toThrow()
  room.act(1, { type: 'start', revision: room.revision, vacant: {} })
  expect(room.started).toBe(true)
})

it('keeps the exact roll and replaces both colors of a disconnected doubles seat', () => {
  vi.useFakeTimers()
  const { room, host } = create(true)
  start(room)
  const result = room.snapshot(0).reserved
  room.disconnect(0)
  const cmd = { type: 'replace' as const, seat: 0, revision: room.revision }
  vi.advanceTimersByTime(60000)
  room.succeed()
  expect(() => room.act(1, cmd)).toThrow()
  vi.advanceTimersByTime(60000)
  expect(() => room.act(null, cmd)).toThrow()
  room.act(1, cmd)
  expect(() => room.seat(host)).toThrow()
  expect(room.snapshot(null).names[0]).toBeUndefined()
  expect(room.automatic).toBe(true)
  room.tick()
  expect(room.game.lastRoll).toBe(result)
  expect(room.game.players).toEqual([2, 1, 2, 1])
})

it('persists a held roll, credentials, deadline and creation quota across database reopen', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ludo-test-'))
  const path = join(directory, 'rooms.sqlite')
  let db = new Storage(path)
  try {
    const { room, host, guest } = create()
    start(room)
    room.act(0, { type: 'press', revision: room.revision })
    for (let i = 0; i < 30; i++) expect(db.allowCreation('one')).toBe(true)
    db.save(room, 'one')
    db.close()
    db = new Storage(path)
    expect(db.allowCreation('one')).toBe(false)
    expect(db.allowCreation('two')).toBe(true)
    const [{ room: restored, creator }] = db.restore()
    expect(creator).toBe('one')
    expect(restored.snapshot(restored.seat(host))).toEqual(room.snapshot(0))
    expect(restored.snapshot(restored.seat(guest)).reserved).toBeUndefined()
    expect(restored.due).toBe(room.due)
    restored.tick()
    expect(restored.game.lastRoll).toBe(room.snapshot(0).reserved)
    expect(restored.revision).toBe(room.revision + 1)
    db.remove(restored.id)
    expect(db.restore()).toHaveLength(0)
  } finally {
    db.close()
    rmSync(directory, { recursive: true })
  }
})

it('expires empty lobbies, waiting rooms and idle games on separate deadlines', () => {
  const { room } = create()
  const now = Date.now()
  expect(room.expired(now + 600000)).toBe(false)
  expect(room.expired(now + 1800000)).toBe(true)
  room.disconnect(0)
  room.disconnect(1)
  expect(room.expired(now + 299999)).toBe(false)
  expect(room.expired(Date.now() + 300000)).toBe(true)
  room.reconnect(0)
  room.reconnect(1)
  start(room)
  expect(room.expired(Date.now() + 1800000)).toBe(false)
  expect(room.expired(Date.now() + 7200000)).toBe(true)
  room.disconnect(0)
  expect(room.expired(Date.now() + 600000)).toBe(false)
  const beforeLastLeave = Date.now()
  room.disconnect(1)
  // Even recent automatic game activity must not extend the empty-room grace period.
  room.activity = Date.now() + 590000
  expect(room.expired(beforeLastLeave + 599999)).toBe(false)
  expect(room.expired(Date.now() + 600000)).toBe(true)
  room.reconnect(1)
  expect(room.expired(Date.now() + 600000)).toBe(false)
  room.activity += 86000000
  expect(room.expired(Date.now() + 86400000)).toBe(true)
})
