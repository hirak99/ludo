import { defineConfig } from 'vite'

// For a private preview only. The SSH client listens on loopback, never on the tailnet.
export default defineConfig({
  preview: {
    proxy: {
      '^/rooms$': { target: 'http://127.0.0.1:18787', ws: true },
    },
  },
})
