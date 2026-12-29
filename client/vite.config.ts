import { defineConfig } from 'vite';

export default defineConfig({
  // Phaser alone is over the default 500 kB warning limit.
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  server: { host: true },
});
