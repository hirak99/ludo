import { on, once } from 'node:events'
import { createServer } from 'node:http'
import { WebSocket } from 'ws'
import { expect, it } from 'vitest'
import { attachRooms } from '../server/socket'
import { defaults } from '../src/engine/types'
import { legalMoves } from '../src/engine/moves'
import type { Command, Reply } from '../src/multiplayer/protocol'

it('synchronizes a turn across two sockets and a spectator, then resumes the host', async () => {
  const server = createServer()
  attachRooms(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('No TCP address')
  const host = `127.0.0.1:${address.port}`
  const peers: WebSocket[] = []
  async function connect() {
    const socket = new WebSocket(`ws://${host}/rooms`, { origin: `http://${host}` })
    peers.push(socket)
    const messages = on(socket, 'message')
    await once(socket, 'open')
    return {
      send: (cmd: Command) => socket.send(JSON.stringify(cmd)),
      async read<T extends Reply['type']>(type: T) {
        const { value } = await messages.next()
        if (!value) throw Error('Socket closed before expected reply')
        const reply = JSON.parse(value[0].toString())
        expect(reply.type).toBe(type)
        return reply as Extract<Reply, { type: T }>
      },
    }
  }
  try {
    const yellow = await connect(), red = await connect(), watcher = await connect()
    const config = { ...defaults, players: [1, 0, 1, 0], rules: { ...defaults.rules, pegsOnStart: 1, extraThrows: 0 } }
    yellow.send({ type: 'create', seat: 2, name: 'Host', delay: 650, config })
    const { id, credentials } = await yellow.read('credentials')
    await yellow.read('state')
    red.send({ type: 'enter', id })
    await red.read('state')
    red.send({ type: 'join', name: 'Guest', seat: 0 })
    await red.read('credentials')
    await red.read('state')
    const lobby = await yellow.read('state')
    yellow.send({ type: 'start', revision: lobby.revision, vacant: {} })
    const { revision, reserved } = await red.read('state')
    expect(reserved).toBeDefined()
    expect(await yellow.read('state')).not.toHaveProperty('reserved')
    watcher.send({ type: 'enter', id })
    expect(await watcher.read('state')).not.toHaveProperty('reserved')
    watcher.send({ type: 'roll', revision })
    await watcher.read('error')
    expect((await watcher.read('state')).revision).toBe(revision)
    red.send({ type: 'press', revision })
    await watcher.read('spin')
    await yellow.read('spin')
    red.send({ type: 'roll', revision })
    const rolled = await red.read('state')
    expect(rolled.game.lastRoll).toBe(reserved)
    for (const peer of [yellow, watcher]) expect((await peer.read('state')).game).toEqual(rolled.game)
    red.send({ type: 'move', revision: rolled.revision, move: legalMoves(rolled.game)[0] })
    const next = await yellow.read('state')
    expect(next.game.turn).toBe(2)
    expect(next.trail).toHaveLength(1)
    expect((await watcher.read('state')).trail).toEqual(next.trail)
    peers[0].close()
    const restored = await connect()
    restored.send({ type: 'enter', id, credentials })
    expect(await restored.read('state')).toEqual(next)
  } finally {
    for (const peer of peers) peer.terminate()
    server.close()
  }
})
