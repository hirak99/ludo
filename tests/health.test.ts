import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { probe } from '../src/multiplayer/health'

class ProbeSocket {
  static current: ProbeSocket
  onopen?: () => void
  onclose?: (event: { code: number }) => void
  onerror?: () => void
  send = vi.fn()
  close = vi.fn()
  constructor() {
    ProbeSocket.current = this
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('location', { protocol: 'https:', host: 'play.example.org' })
  vi.stubGlobal('WebSocket', ProbeSocket)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('requires the room server acknowledgement, not just a WebSocket handshake', async () => {
  const result = probe(new AbortController().signal)
  const socket = ProbeSocket.current
  socket.onopen!()
  expect(JSON.parse(socket.send.mock.calls[0][0])).toEqual({ type: 'enter', id: 'health' })
  socket.onclose!({ code: 4001 })
  expect(await result).toBe('ready')
  expect(vi.getTimerCount()).toBe(0)
})

it('distinguishes blocked, offline and unresponsive connections', async () => {
  const signal = new AbortController().signal
  const blocked = probe(signal)
  ProbeSocket.current.onerror!()
  expect(await blocked).toBe('unreachable')
  const stalled = probe(signal)
  vi.advanceTimersByTime(5000)
  expect(await stalled).toBe('timeout')
  expect(ProbeSocket.current.close).toHaveBeenCalledOnce()
  vi.stubGlobal('navigator', { onLine: false })
  expect(await probe(signal)).toBe('offline')
})

it('closes a pending socket when the dialog is dismissed', async () => {
  const controller = new AbortController()
  const result = probe(controller.signal)
  controller.abort()
  expect(await result).toBe('cancelled')
  expect(ProbeSocket.current.close).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})
