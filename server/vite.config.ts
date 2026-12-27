import { Server } from 'node:http'
import { defineConfig } from 'vite'
import { attachRooms } from './socket'

export default defineConfig({
  define: { 'import.meta.env.VITE_MULTIPLAYER': 'true' },
  plugins: [
    {
      name: 'local-ludo-rooms',
      configureServer(server) {
        if (server.httpServer instanceof Server) attachRooms(server.httpServer)
      },
    },
  ],
})
