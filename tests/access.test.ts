import { expect, it } from 'vitest'
import { clientAddress } from '../server/socket'

const origin = 'https://play.example.org'
const policy = { origins: [origin], behindProxy: true }
function request(forwarded?: string, site = origin, remote = '127.0.0.1') {
  return {
    socket: { remoteAddress: remote },
    headers: { origin: site, host: 'play.example.org', 'x-forwarded-for': forwarded },
  }
}

it('requires an exact browser origin and a valid last hop from the loopback proxy', () => {
  expect(clientAddress(request('192.0.2.1, 2001:db8::1'), policy)).toBe('2001:db8::1')
  expect(clientAddress(request('192.0.2.1'), policy)).toBe('192.0.2.1')
  expect(clientAddress(request('192.0.2.1', origin + '.example.com'), policy)).toBeUndefined()
  expect(clientAddress(request('192.0.2.1', origin, '192.0.2.3'), policy)).toBeUndefined()
  expect(clientAddress(request(), policy)).toBeUndefined()
  expect(clientAddress(request('192.0.2.1, invalid'), policy)).toBeUndefined()
})

it('ignores forwarding headers on direct connections', () => {
  expect(clientAddress(request('192.0.2.1'), { ...policy, behindProxy: false })).toBe('127.0.0.1')
  expect(clientAddress(request('192.0.2.1'))).toBe('127.0.0.1')
})
