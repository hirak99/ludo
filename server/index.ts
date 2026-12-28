import { createServer } from 'node:http'
import { isAbsolute } from 'node:path'
import { attachRooms } from './socket'
import { readStats } from './admin'

process.umask(0o077)
const { LUDO_DB, LUDO_ORIGINS, LUDO_PROXY = '0', LUDO_PORT = '8787' } = process.env
const port = Number(LUDO_PORT)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid LUDO_PORT')
if (!LUDO_DB || !isAbsolute(LUDO_DB)) throw Error('Set LUDO_DB to an absolute path outside the web root')
if (!['0', '1'].includes(LUDO_PROXY)) throw Error('LUDO_PROXY must be 0 or 1')
const origins = (LUDO_ORIGINS ?? '').split(',').map(s => s.trim())
for (const origin of origins) {
  if (!/^https?:\/\//.test(origin) || new URL(origin).origin !== origin)
    throw Error('Set LUDO_ORIGINS to exact HTTP(S) origins without paths or trailing slashes')
}

const server = createServer({ headersTimeout: 10000, requestTimeout: 15000 }, (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'GET' && req.url === '/health') return res.end('ok\n')
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (req.method === 'GET' && url.pathname === '/admin') {
    const days = Math.trunc(Number(url.searchParams.get('days')))
    try {
      const page = readStats(LUDO_DB, days >= 1 && days <= 366 ? days : 30, shutdown.connections())
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
      return res.end(page)
    } catch (err) {
      console.error('Failed to read statistics', err)
      return res.writeHead(500).end()
    }
  }
  res.writeHead(404).end()
})
const shutdown = attachRooms(server, LUDO_DB, { origins, behindProxy: LUDO_PROXY === '1' })
server.listen(port, '127.0.0.1', () => console.log(`Ludo listening on 127.0.0.1:${port}`))
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  shutdown()
  setTimeout(() => process.exit(1), 5000).unref()
})
