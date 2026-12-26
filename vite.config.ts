import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'icons/apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
      ],
      manifest: {
        name: '山海异灵录',
        short_name: '山海异灵录',
        description: '国风山海经神兽竖屏抽卡放置养成手游',
        lang: 'zh-CN',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F5F1E8',
        theme_color: '#171614',
        start_url: '.',
        scope: '.',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2,m4a,mp3,json}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/zustand/') || id.includes('node_modules/lz-string/')) {
            return 'state-vendor';
          }
          if (id.includes('/src/data/') || id.includes('/src/engine/')) {
            return 'game-core';
          }
          if (
            id.includes('/src/components/battle/') ||
            id.includes('/src/components/realm/') ||
            id.includes('/src/components/campaign/')
          ) {
            return 'battle-realm';
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
