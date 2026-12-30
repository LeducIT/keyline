import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    outDir: 'dist/client',
    rolldownOptions: {
      // This entry point runs entirely on the client.
      onwarn(warning, warn) {
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('use client')) return
        warn(warning)
      },
    },
  },
})
