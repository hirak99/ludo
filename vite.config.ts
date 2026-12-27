import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    fs: {
      // Setting deny replaces Vite's defaults. Keep those protections too.
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/_UNSHARED', '**/_UNSHARED/**'],
    },
    watch: { ignored: ['**/_UNSHARED/**'] },
  },
})
