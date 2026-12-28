import { expect, it } from 'vitest'
import { defaults, standings } from '../src/engine/types'
import { legalMoves } from '../src/engine/moves'
import { Room } from '../server/room'

function lobby(players = [1, 0, 1, 0]) {
  const config = { ...defaults, players, rules: { ...defaults.rules, pegsOnStart: 1, extraThrows: 0 } }
  const room = new Room({ type: 'create', seat: 2, name: 'Host', config, delay: 650 })
  const host = room.join(2, 'Host')
  return { room, host }
}

it('keeps seat and host credentials private and rejects conflicting claims', () => {
  const { room, host } = lobby()
  expect(room.seat(host)).toBe(2)
  expect(() => room.seat({ token: host.token })).toThrow()
  expect(() => room.join(2, 'Other')).toThrow()
  const guest = room.join(0, 'Guest')
  expect(room.seat(guest)).toBe(0)
  const publicView = JSON.stringify(room.snapshot(null))
  for (const token of [host.token, host.hostToken!, guest.token]) expect(publicView).not.toContain(token)
  expect(() => room.act(0, { type: 'start', revision: room.revision, vacant: {} })).toThrow()
})

it('requires the host to resolve vacancies without dropping below two players', () => {
  const { room } = lobby([1, 1, 1, 0])
  const cmd = { type: 'start' as const, revision: room.revision, vacant: {} }
  expect(() => room.act(2, cmd)).toThrow()
  expect(() => room.act(2, { ...cmd, vacant: { 0: 0, 1: 0 } })).toThrow()
  room.act(2, { ...cmd, vacant: { 0: 2, 1: 0 } })
  expect(room.game.players).toEqual([2, 0, 1, 0])
  expect(() => room.join(1, 'Late')).toThrow() // Off, so there is no computer to take over.
  while (room.automatic) room.tick()
  expect(room.game.turn).toBe(2)
})

it('reveals one reserved result only to the roller and consumes it once on timeout', () => {
  const { room } = lobby()
  const guest = room.join(0, 'Guest')
  room.act(2, { type: 'start', revision: room.revision, vacant: {} })
  const { revision, reserved } = room.snapshot(0)
  expect(reserved).toBeGreaterThan(0)
  expect(room.snapshot(null).reserved).toBeUndefined()
  expect(room.snapshot(2).reserved).toBeUndefined()
  for (const seat of [null, 2]) expect(() => room.act(seat, { type: 'roll', revision })).toThrow()
  room.act(0, { type: 'press', revision })
  expect(room.snapshot(room.seat(guest)).reserved).toBe(reserved)
  room.tick()
  expect(room.game.lastRoll).toBe(reserved)
  expect(room.snapshot(0).reserved).toBeUndefined()
  expect(() => room.act(0, { type: 'roll', revision })).toThrow()
  const move = legalMoves(room.game)[0]
  expect(() => room.act(0, { type: 'move', revision: revision + 1, move: { ...move, to: 255 } })).toThrow()
  room.act(0, { type: 'move', revision: revision + 1, move })
  expect(room.snapshot(null).trail).toHaveLength(1)
  expect(room.game.turn).toBe(2)
  expect(standings(room.game)).toBeNull()
})
