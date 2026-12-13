import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/client/' : '/',
  build: { outDir: '../laravel/public/client', emptyOutDir: true },
  plugins: [react()],
  server: {
    // Windows-mounted folders in WSL can miss native file change notifications.
    watch: { usePolling: true, interval: 750 },
    proxy: {
      '/crm': { target: 'http://127.0.0.1:8000', changeOrigin: true },
      '/login': { target: 'http://127.0.0.1:8000', changeOrigin: true },
    },
  },
}));
