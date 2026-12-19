import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// L'application est servie depuis https://<compte>.github.io/gigand-travel/
export default defineConfig({
  base: '/gigand-travel/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-180.png'],
      manifest: {
        name: 'Gigand Travel',
        short_name: 'Gigand Travel',
        description: 'Notre carnet de voyage, nos missions et nos souvenirs.',
        lang: 'fr',
        theme_color: '#244C48',
        background_color: '#F5EBDD',
        display: 'standalone',
        start_url: '/gigand-travel/',
        scope: '/gigand-travel/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2,json}'], maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/gigand-travel/index.html'
      }
    })
  ],
  test: { environment: 'node' }
} as never);
