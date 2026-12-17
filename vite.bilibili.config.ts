import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [vue()],
  define: { 'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'production') },
  build: {
    emptyOutDir: false,
    lib: {
      entry: fileURLToPath(new URL('./src/platforms/bilibili/main.ts', import.meta.url)),
      name: 'BilibiliCopy',
      formats: ['iife'],
      fileName: () => 'content_scripts/bilibiliCopy.js',
    },
    rollupOptions: { output: { assetFileNames: 'content_scripts/bilibiliCopy.[ext]' } },
  },
});
