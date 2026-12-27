import { WebSocket, WebSocketServer } from 'ws'
import type { Server } from 'node:http'
import type { Command, Reply } from '../src/multiplayer/protocol'
import { Room } from './room'

// In-memory transport for local trials. Each socket is bound to a seat only after authentication.
class Channel {
  peers = new Map<WebSocket, number | null>()
  timer?: NodeJS.Timeout
  idleSince = Date.now()
  constructor(readonly room: Room) {}
  update(spinner?: WebSocket) {
    for (const [peer, seat] of this.peers) {
      if (!spinner) send(peer, this.room.snapshot(seat))
      else if (peer !== spinner) send(peer, { type: 'spin' })
    }
    clearTimeout(this.timer)
    if (!this.room.automatic) return
    this.timer = setTimeout(
      () => {
        this.room.tick()
        this.update()
      },
      this.room.spinning ? 10000 : this.room.delay,
    )
  }
}
function send(peer: WebSocket, data: Reply) {
  if (peer.bufferedAmount > 256 * 1024) return peer.terminate()
  if (peer.readyState === WebSocket.OPEN) peer.send(JSON.stringify(data))
}
export function attachRooms(server: Server) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 })
  const rooms = new Map<string, Channel>()
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/rooms') return
    if (
      req.headers.origin !== `http://${req.headers.host}` &&
      req.headers.origin !== `https://${req.headers.host}`
    )
      return socket.destroy()
    sockets.handleUpgrade(req, socket, head, (peer) => sockets.emit('connection', peer))
  })
  const cleanup = setInterval(() => {
    for (const [id, c] of rooms)
      if (!c.peers.size && Date.now() - c.idleSince > 600000) {
        clearTimeout(c.timer)
        rooms.delete(id)
      }
  }, 60000).unref()
  server.on('close', () => {
    clearInterval(cleanup)
    for (const c of rooms.values()) clearTimeout(c.timer)
    for (const peer of sockets.clients) peer.terminate()
    sockets.close()
  })
  sockets.on('connection', (peer) => {
    let channel: Channel | undefined
    let seat: number | null = null
    peer.on('error', () => peer.terminate())
    peer.on('close', () => {
      if (!channel) return
      channel.peers.delete(peer)
      channel.idleSince = Date.now()
    })
    peer.on('message', (raw) => {
      try {
        const cmd: Command = JSON.parse(raw.toString())
        if (!channel) {
          if (cmd.type === 'create') {
            if (rooms.size >= 100) throw Error('Server full')
            const room = new Room(cmd)
            const credentials = room.join(cmd.seat, cmd.name)
            channel = new Channel(room)
            rooms.set(room.id, channel)
            seat = cmd.seat
            send(peer, { type: 'credentials', id: room.id, credentials })
          } else if (cmd.type === 'enter') {
            const existing = rooms.get(cmd.id)
            if (!existing) throw Error('Room not found or expired')
            seat = existing.room.seat(cmd.credentials)
            channel = existing
          } else throw Error('Enter a room first')
          channel.peers.set(peer, seat)
          send(peer, channel.room.snapshot(seat))
          return
        }
        const room = channel.room
        if (cmd.type === 'join' && seat === null) {
          const credentials = room.join(cmd.seat, cmd.name)
          seat = cmd.seat
          channel.peers.set(peer, seat)
          send(peer, { type: 'credentials', id: room.id, credentials })
        } else room.act(seat, cmd)
        channel.update(cmd.type === 'press' ? peer : undefined)
      } catch (e) {
        send(peer, {
          type: 'error',
          message: e instanceof Error && e.constructor === Error ? e.message : 'Invalid request',
        })
        if (channel) send(peer, channel.room.snapshot(seat))
      }
    })
  })
}
