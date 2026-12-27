import { on, once } from 'node:events'
import { createServer } from 'node:http'
import { WebSocket } from 'ws'
import { expect, it } from 'vitest'
import { attachRooms } from '../server/socket'
import { defaults } from '../src/engine/types'
import type { Command, Reply } from '../src/multiplayer/protocol'

it('relays preset reactions from seated players to pages that understand them', async () => {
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
    const read = async (): Promise<Reply> => JSON.parse((await messages.next()).value![0].toString())
    return {
      send: (cmd: Command) => socket.send(JSON.stringify(cmd)),
      read,
      async until<T extends Reply['type']>(type: T) {
        const seen: Reply['type'][] = []
        for (;;) {
          const reply = await read()
          if (reply.type === type) return { reply: reply as Extract<Reply, { type: T }>, seen }
          seen.push(reply.type)
        }
      },
    }
  }
  try {
    const hostPage = await connect()
    const config = { ...defaults, players: [1, 0, 1, 0] }
    hostPage.send({ type: 'create', seat: 0, name: '', delay: 650, config, reactions: true })
    const { id } = (await hostPage.until('credentials')).reply
    const guest = await connect()
    const oldPage = await connect()
    const watcher = await connect()
    guest.send({ type: 'enter', id, reactions: true })
    await guest.until('state')
    guest.send({ type: 'join', seat: 2, name: 'Guest' })
    await guest.until('state')
    oldPage.send({ type: 'enter', id })
    await oldPage.until('state')
    watcher.send({ type: 'enter', id, reactions: true })
    const { revision } = (await watcher.until('state')).reply
    hostPage.send({ type: 'start', revision, vacant: {} })
    for (const page of [hostPage, guest, oldPage, watcher])
      while (!(await page.until('state')).reply.started);

    watcher.send({ type: 'react', id: 0 })
    guest.send({ type: 'react', id: 999 })
    for (let i = 0; i < 12; i++) guest.send({ type: 'react', id: 1 })
    // A rejected command marks the end of everything the guest sent before it.
    guest.send({ type: 'pass', revision: -1 })
    const { seen } = await guest.until('error')
    expect(seen).toEqual(Array(8).fill('react'))
    expect((await watcher.until('react')).reply).toEqual({ type: 'react', seat: 2, id: 1 })
    hostPage.send({ type: 'press', revision: revision + 1 })
    expect((await oldPage.read()).type).toBe('spin')
  } finally {
    shutdown()
  }
})
