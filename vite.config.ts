import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// ChessNow is a purely client-side app: no backend, no API keys.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: false,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
  },
});
