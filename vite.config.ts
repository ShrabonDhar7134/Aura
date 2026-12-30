import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  const showcase = mode === 'showcase';
  // GitHub Pages serves the site from a folder named after the repository. The workflow passes it as BASE_PATH, for example /Aura/.
  const base = showcase ? './' : process.env.BASE_PATH || '/';
  return {
    // The showcase build is a folder that runs from anywhere: relative paths, demo data, no network.
    base,
    plugins: [
      react(),
      !showcase && VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'AURA: the sky, tuned to you', short_name: 'AURA', description: 'A personal weather homepage under a living sky.',
          start_url: base, scope: base, display: 'standalone', background_color: '#bcd5e5', theme_color: '#bcd5e5', categories: ['weather'],
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
          shortcuts: [{ name: 'Find a window', url: `${base}move` }, { name: 'Breathe', url: `${base}breathe` }],
        },
        // The app shell is precached. Forecasts are kept by the app itself (src/data/cache.ts), so stale data is always labelled.
        workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['**/*vietnamese*', '**/Atlas-*', '**/maplibre*'],
          // Heavy pieces are kept after their first use, so a place you have looked at still opens without a network.
          runtimeCaching: [
            { urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/(cast|ground|earth)\/|\/(Atlas-|maplibre)/.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'aura-stage', expiration: { maxEntries: 60 } } },
            { urlPattern: ({ url }) => url.hostname === 'tiles.openfreemap.org', handler: 'StaleWhileRevalidate', options: { cacheName: 'aura-places', expiration: { maxEntries: 300, maxAgeSeconds: 14 * 86_400 } } },
          ],
          navigateFallback: `${base}index.html`, maximumFileSizeToCacheInBytes: 3_000_000 },
      }),
    ],
    build: { outDir: showcase ? 'dist-showcase' : 'dist', target: 'es2022', chunkSizeWarningLimit: 1100 },
    test: { include: ['tests/**/*.test.ts'], environment: 'node' },
  };
});
