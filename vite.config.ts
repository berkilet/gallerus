/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Tauri expects a fixed dev port; WebView2 is evergreen Chromium so a modern target is fine.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  build: { target: 'chrome105', sourcemap: false, chunkSizeWarningLimit: 1500 },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    environment: 'node',
    // Node would pick svg2pdf's UMD build, which expects a global jsPDF; use the ES build like the app does.
    alias: { 'svg2pdf.js': fileURLToPath(new URL('./node_modules/svg2pdf.js/dist/svg2pdf.es.js', import.meta.url)) },
  },
});
