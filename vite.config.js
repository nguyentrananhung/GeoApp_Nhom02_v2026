import { defineConfig } from 'vite';

export default defineConfig({
  build: {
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
