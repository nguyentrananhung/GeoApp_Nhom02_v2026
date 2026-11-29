import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('./electron/renderer/', import.meta.url)),
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    rolldownOptions: {
      onLog(level, log, handler) {
        // Fluent UI ships client directives for server-component consumers.
        if (log.code === 'MODULE_LEVEL_DIRECTIVE' && log.message.includes('"use client"')
          && log.id?.includes('/node_modules/')) return;
        handler(level, log);
      },
    },
  },
});
