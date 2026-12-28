import { WebSocket, WebSocketServer } from 'ws'
import type { IncomingMessage, Server } from 'node:http'
import { isIP } from 'node:net'
import type { Command, Reply } from '../src/multiplayer/protocol'
import { presets, throttle } from '../src/multiplayer/presets'
import { Room } from './room'
import { Storage } from './storage'

function send(peer: WebSocket, data: Reply) {
  if (peer.bufferedAmount > 256 * 1024) return peer.terminate()
  if (peer.readyState === WebSocket.OPEN) peer.send(JSON.stringify(data))
}

class Channel {
  peers = new Map<WebSocket, number | null>()
  // Pages opened before reactions existed would mistake one for a game snapshot.
  reactive = new WeakSet<WebSocket>()
  // Entered through the watch link: never offered a seat or the room's own address.
  watchers = new WeakSet<WebSocket>()
  private allowances: Record<number, () => boolean> = {}
  timer?: NodeJS.Timeout
  closed = false
  private presence = ''
  constructor(
    readonly room: Room,
    readonly creator: string,
    private storage: Storage,
  ) {
    this.presence = JSON.stringify(room.presence())
  }

  save() {
    try {
      this.storage.save(this.room, this.creator)
    } catch (err) {
      // Never acknowledge an uncommitted state or allow more actions against it.
      this.close(1011, 'Storage unavailable')
      console.error('Failed to persist game', err)
      return false
    }
    return true
  }
  close(code: number, reason: string) {
    this.closed = true
    clearTimeout(this.timer)
    for (const peer of this.peers.keys()) peer.close(code, reason)
  }
  leave(peer: WebSocket) {
    const seat = this.peers.get(peer)
    this.peers.delete(peer)
    if (this.closed || seat == null || [...this.peers.values()].includes(seat)) return
    this.room.disconnect(seat)
    this.save()
  }
  checkPresence() {
    if (this.room.succeed() && !this.save()) return
    const presence = this.room.presence()
    const key = JSON.stringify(presence)
    if (key === this.presence) return
    this.presence = key
    for (const peer of this.peers.keys()) send(peer, { type: 'presence', ...presence })
  }
  react(seat: number, id: number) {
    // Per seat, so extra tabs don't add to it. Extras are dropped, not punished.
    if (!(this.allowances[seat] ??= throttle(8))()) return
    for (const peer of this.peers.keys())
      if (this.reactive.has(peer)) send(peer, { type: 'react', seat, id })
  }
  schedule() {
    clearTimeout(this.timer)
    if (this.closed || !this.room.automatic) return
    this.timer = setTimeout(
      () => {
        this.room.tick()
        if (this.save()) this.update()
      },
      Math.max(0, (this.room.due ?? Date.now()) - Date.now()),
    )
  }
  // Before the start, someone without a seat is usually about to take one.
  countSpectators() {
    if (!this.room.started) return
    const watching = [...this.peers.values()].filter((seat) => seat === null).length
    this.storage.count((m) => m.spectators(this.room, watching))
  }
  update(spinner?: WebSocket) {
    this.countSpectators()
    this.presence = JSON.stringify(this.room.presence())
    for (const [peer, seat] of this.peers) {
      if (!spinner) send(peer, this.room.snapshot(seat, this.watchers.has(peer)))
      else if (peer !== spinner) send(peer, { type: 'spin' })
    }
    this.schedule()
  }
}

export interface AccessPolicy {
  origins: readonly string[]
  behindProxy: boolean
}

// Production trusts exactly one local proxy. It must append the real address
// or replace X-Forwarded-For, never pass the incoming header through unchanged.
export function clientAddress(
  req: { headers: IncomingMessage['headers']; socket: { remoteAddress?: string } },
  policy?: AccessPolicy,
) {
  const remote = req.socket.remoteAddress
  const origin = req.headers.origin
  if (!remote || !origin) return
  if (!policy) {
    if (origin === `http://${req.headers.host}` || origin === `https://${req.headers.host}`) return remote
    return
  }
  if (!policy.origins.includes(origin)) return
  if (!policy.behindProxy) return remote
  if (remote !== '127.0.0.1') return
  const header = req.headers['x-forwarded-for']
  if (typeof header !== 'string') return
  const ip = header.split(',').at(-1)!.trim()
  if (isIP(ip)) return ip
}

export function attachRooms(server: Server, path = ':memory:', policy?: AccessPolicy) {
  const storage = new Storage(path)
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 })
  const rooms = new Map<string, Channel>()
  const connections = new Map<string, number>()
  const awaitingPong = new Set<WebSocket>()
  for (const { room, creator } of storage.restore()) {
    if (room.expired()) {
      storage.remove(room)
      continue
    }
    const channel = new Channel(room, creator, storage)
    rooms.set(room.id, channel)
    if (channel.save()) channel.schedule()
  }
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/rooms') {
      if (policy) socket.destroy() // Vite handles its own upgrade requests in development.
      return
    }
    const ip = clientAddress(req, policy)
    if (!ip || (connections.get(ip) ?? 0) >= 50 || sockets.clients.size >= 512) return socket.destroy()
    sockets.handleUpgrade(req, socket, head, (peer) => connect(peer, ip))
  })
  const heartbeat = setInterval(() => {
    storage.prune()
    for (const peer of sockets.clients) {
      if (awaitingPong.has(peer)) peer.terminate()
      else if (peer.readyState === WebSocket.OPEN) {
        awaitingPong.add(peer)
        peer.ping()
      }
    }
  }, 15000).unref()
  const sweep = setInterval(() => {
    for (const [id, c] of rooms) {
      if (c.closed) continue
      if (c.room.expired()) {
        c.close(4001, 'Room expired')
        storage.remove(c.room)
        rooms.delete(id)
      } else c.checkPresence()
    }
  }, 1000).unref()
  server.on('close', () => {
    clearInterval(sweep)
    clearInterval(heartbeat)
    for (const c of rooms.values()) c.close(1001, 'Restarting')
    for (const peer of sockets.clients) peer.terminate()
    sockets.close()
    storage.close()
  })
  // HTTP server.close() alone does not close upgraded WebSocket connections.
  const shutdown = () => {
    for (const peer of sockets.clients) peer.close(1001, 'Restarting')
    server.close()
  }
  return Object.assign(shutdown, { connections: () => sockets.clients.size })
  function connect(peer: WebSocket, ip: string) {
    let channel: Channel | undefined
    let seat: number | null = null
    let budget = 20,
      last = Date.now()
    connections.set(ip, (connections.get(ip) ?? 0) + 1)
    const deadline = setTimeout(() => peer.terminate(), 15000)
    peer.on('pong', () => awaitingPong.delete(peer))
    peer.on('error', () => peer.terminate())
    peer.on('close', () => {
      clearTimeout(deadline)
      awaitingPong.delete(peer)
      const n = connections.get(ip)! - 1
      if (n) connections.set(ip, n)
      else connections.delete(ip)
      channel?.leave(peer)
    })
    peer.on('message', (raw) => {
      if (peer.readyState !== WebSocket.OPEN || channel?.closed) return
      const now = Date.now()
      budget = Math.min(20, budget + (now - last) / 100) - 1
      last = now
      if (budget < 0) return peer.close(1008, 'Too many messages')
      try {
        const cmd: Command = JSON.parse(raw.toString())
        if (!channel) {
          if (cmd.type === 'create') {
            if (rooms.size >= 500) throw Error('Server full. Try again later.')
            if ([...rooms.values()].filter((c) => c.creator === ip && !c.room.finished).length >= 30)
              throw Error('This network already has 30 active rooms. Try again later.')
            const room = new Room(cmd)
            const credentials = room.join(cmd.seat, cmd.name)
            if (!storage.allowCreation(ip))
              throw Error('This network created 30 rooms in 10 minutes. Please wait before creating another.')
            channel = new Channel(room, ip, storage)
            rooms.set(room.id, channel)
            seat = cmd.seat
            channel.peers.set(peer, seat)
            if (cmd.reactions) channel.reactive.add(peer)
            if (!channel.save()) return
            send(peer, { type: 'credentials', id: room.id, credentials })
          } else if (cmd.type === 'enter') {
            const invited = rooms.get(cmd.id)
            const existing = invited ?? [...rooms.values()].find((c) => c.room.watchId === cmd.id)
            if (!existing || existing.closed || existing.room.expired())
              return peer.close(4001, 'Room not found or expired')
            try {
              seat = existing.room.seat(invited ? cmd.credentials : undefined)
            } catch {
              return peer.close(4002, 'Seat no longer available')
            }
            if (seat === null && [...existing.peers.values()].filter((s) => s === null).length >= 12)
              return peer.close(4003, 'Spectator limit reached')
            channel = existing
            channel.peers.set(peer, seat)
            if (!invited) channel.watchers.add(peer)
            if (cmd.reactions) channel.reactive.add(peer)
            if (seat !== null) {
              channel.room.succeed()
              channel.room.reconnect(seat)
              if (!channel.save()) return
            }
          } else throw Error('Enter a room first')
          clearTimeout(deadline)
          storage.count((m) => m.visitor(ip))
          channel.countSpectators()
          send(peer, channel.room.snapshot(seat, channel.watchers.has(peer)))
          channel.checkPresence()
          return
        }
        if (channel.watchers.has(peer)) return
        const room = channel.room
        if (cmd.type === 'react') {
          if (seat !== null && room.started && Number.isInteger(cmd.id) && presets[cmd.id])
            channel.react(seat, cmd.id)
          return
        }
        if (cmd.type === 'join' && seat === null) {
          const credentials = room.join(cmd.seat, cmd.name)
          seat = cmd.seat
          channel.peers.set(peer, seat)
          if (!channel.save()) return
          send(peer, { type: 'credentials', id: room.id, credentials })
        } else {
          room.act(seat, cmd)
          if (!channel.save()) return
        }
        channel.update(cmd.type === 'press' ? peer : undefined)
      } catch (e) {
        send(peer, {
          type: 'error',
          message: e instanceof Error && e.constructor === Error ? e.message : 'Invalid request',
        })
        if (channel) send(peer, channel.room.snapshot(seat, channel.watchers.has(peer)))
      }
    })
  }
}
