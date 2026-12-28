import { on, once } from 'node:events'
import { createServer } from 'node:http'
import { WebSocket } from 'ws'
import { expect, it } from 'vitest'
import { Room } from '../server/room'
import { attachRooms } from '../server/socket'
import { defaults } from '../src/engine/types'
import type { Command, Reply } from '../src/multiplayer/protocol'

const config = { ...defaults, players: [1, 0, 1, 0] }

it('lets a watch link follow a game without giving access to a seat', async () => {
  const server = createServer()
  const shutdown = attachRooms(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('No TCP address')
  const host = `127.0.0.1:${address.port}`
  async function connect() {
    const socket = new WebSocket(`ws://${host}/rooms`, { origin: `http://${host}` })
    const messages = on(socket, 'message')
    await once(socket, 'open')
    return {
      send: (cmd: Command) => socket.send(JSON.stringify(cmd)),
      async state() {
        for (;;) {
          const reply: Reply = JSON.parse((await messages.next()).value![0].toString())
          if (reply.type === 'state') return reply
        }
      },
    }
  }
  try {
    const player = await connect()
    player.send({ type: 'create', seat: 0, name: '', delay: 650, config })
    const { id, watchId } = await player.state()
    const watcher = await connect()
    watcher.send({ type: 'enter', id: watchId })
    const seen = await watcher.state()
    expect(seen.seat).toBeNull()
    expect(JSON.stringify(seen)).not.toContain(id)
    // Ignored, so the next state the watcher sees is still without a Yellow player.
    watcher.send({ type: 'join', seat: 2, name: 'Intruder' })
    const guest = await connect()
    guest.send({ type: 'enter', id })
    await guest.state()
    guest.send({ type: 'join', seat: 2, name: 'Guest' })
    const joined = await watcher.state()
    expect(joined.names[2]).toBe('Guest')
    expect(joined.id).toBe(watchId)
  } finally {
    shutdown()
  }
})

it('gives rooms saved before watch links a watch address', () => {
  const room = new Room({ type: 'create', seat: 0, name: '', delay: 650, config })
  const { watchId, ...old } = JSON.parse(room.serialize())
  expect(Room.restore(JSON.stringify(old)).watchId).toMatch(/^[0-9a-f]{48}$/)
  expect(Room.restore(room.serialize()).watchId).toBe(watchId)
})

it('lets a latecomer take over a computer after the start', () => {
  const room = new Room({ type: 'create', seat: 0, name: '', delay: 650, config: { ...config, players: [1, 0, 2, 0] } })
  room.join(0, 'Host')
  expect(() => room.join(2, 'Early')).toThrow('Seat unavailable')
  room.act(0, { type: 'start', revision: room.revision, vacant: {} })
  expect(() => room.join(0, 'Intruder')).toThrow('Seat unavailable')
  const credentials = room.join(2, 'Late')
  expect(room.seat(credentials)).toBe(2)
  expect(room.game.players[2]).toBe(1)
  expect(room.snapshot(2).names[2]).toBe('Late')
  expect(() => room.join(2, 'Later')).toThrow('Seat unavailable')
})

it('shares the host’s board theme and refuses unknown ones', () => {
  const create = { type: 'create' as const, seat: 0, name: '', delay: 650, config }
  const room = new Room({ ...create, theme: 'legacy' })
  expect(Room.restore(room.serialize()).snapshot(null).theme).toBe('legacy')
  expect(() => new Room({ ...create, theme: 'neon' as never })).toThrow()
})
