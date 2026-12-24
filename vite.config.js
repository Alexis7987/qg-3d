import { defineConfig } from 'vite';
import localBridgePlugin from './server/localBridgePlugin.js';

export default defineConfig({
  base: './',
  plugins: [localBridgePlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
});
