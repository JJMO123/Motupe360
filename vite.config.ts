import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8')
) as { version?: string };
const appVersion = pkg.version || '1.3.0';

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: [
        '.well-known/assetlinks.json',
        'assets/favicon.png',
        'assets/aistudio/1796369095407_0b722a82.jpg',
        'assets/logo_junior_mattos.png',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-maskable-512x512.png',
        'vendor/pannellum.css',
        'vendor/pannellum.js',
      ],
      manifest: {
        id: '/',
        name: 'Perú en 360° – Turismo Panorámico',
        short_name: 'Perú en 360°',
        description:
          'Explora los lugares turísticos e históricos de Lambayeque y el Perú con recorridos panorámicos 360°, mapas interactivos y comunidad.',
        theme_color: '#161517',
        background_color: '#161517',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'any',
        lang: 'es',
        start_url: '/',
        scope: '/',
        categories: ['travel', 'navigation', 'lifestyle'],
        shortcuts: [
          {
            name: 'Explorar 360°',
            short_name: 'Explorar',
            url: '/#/explore',
            icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Mapa del destino',
            short_name: 'Mapa',
            url: '/#/map',
            icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Negocios Aliados',
            short_name: 'Negocios',
            url: '/#/businesses',
            icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: [
          'index.html',
          'assets/*.{js,css}',
          'pwa-*.png',
          'apple-touch-icon.png',
          'assets/favicon.png',
          'assets/logo_junior_mattos.png',
          'assets/aistudio/1796369095407_0b722a82.jpg',
          'vendor/*.{js,css}',
        ],
        globIgnores: [
          'assets/images/**',
          'assets/images-opt/**',
          'assets/images-preview/**',
          'assets/thumbnails/**',
          'assets/cities/**',
        ],
        dontCacheBustURLsMatching: /^\/assets\/index-.*\.(js|css)$/,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/share\//,
          /^\/\.well-known\//,
          /^\/version\.json$/,
          /^\/sw\.js$/,
          /^\/workbox-.*\.js$/,
          /^\/manifest\.webmanifest$/,
          /^\/assets\//,
        ],
        runtimeCaching: [
          {
            urlPattern: /\/version\.json(?:\?.*)?$/i,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /^https:\/\/firebasestorage\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'peru360-firebase-media-cache',
              expiration: {
                maxEntries: 80,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /\/assets\/images(?:-opt|-preview)?\/.*\.jpg$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'motupe360-panoramas-cache',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /\/assets\/thumbnails\/.*\.png$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'motupe360-thumbnails-cache',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /\/assets\/cities\/.*\.jpg$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'peru360-cities-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /\/assets\/aistudio\/.*\.mp4$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'motupe360-media-cache',
              expiration: {
                maxEntries: 5,
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/[abc]\.tile\.openstreetmap\.org\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'motupe360-osm-tiles-cache',
              expiration: {
                maxEntries: 400,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-firebase': ['firebase/app', 'firebase/auth', 'firebase/firestore', 'firebase/storage'],
          'vendor-leaflet': ['leaflet'],
          'vendor-ui': ['lucide-react', 'qrcode'],
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: false,
  },
});
