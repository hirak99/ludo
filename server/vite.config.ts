import { mkdirSync } from 'node:fs'
import { Server } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from 'vite'
import { attachRooms } from './socket'
import shared from '../vite.config'

export default defineConfig({
  ...shared,
  define: { 'import.meta.env.VITE_MULTIPLAYER': 'true' },
  plugins: [
    {
      name: 'local-ludo-rooms',
      configureServer(server) {
        if (!(server.httpServer instanceof Server)) return
        // Keep credentials and future rolls outside the Vite document root. Each
        // dev listener owns its own database, even when sharing a port number.
        const dir = join(process.env.XDG_STATE_HOME || join(homedir(), '.local/state'), 'ludo')
        mkdirSync(dir, { recursive: true, mode: 0o700 })
        const http = server.httpServer
        http.once('listening', () => {
          const address = http.address()
          if (address && typeof address !== 'string') {
            const listener = `${address.address.replaceAll(':', '_')}-${address.port}`
            attachRooms(http, join(dir, `rooms-${listener}.sqlite`))
          }
        })
      },
    },
  ],
})
