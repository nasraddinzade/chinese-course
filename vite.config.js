import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const PACK = process.env.COURSE_PACK || 'zh';
export default defineConfig({
  root: 'web', plugins: [react()],
  resolve: { alias: { '@pack': path.resolve(`packs/${PACK}`), '@ui': path.resolve('web/src') } },
  build: { outDir: '../dist', emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  server: { host: '127.0.0.1', port: 5186, proxy: Object.fromEntries(['/api', '/audio', '/voice'].map((p) => [p, { target: 'http://127.0.0.1:5185', headers: { origin: 'http://127.0.0.1:5185' } }])) },
});
