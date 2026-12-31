import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { headTags, HOME_DATA, TITLE } from './seo/site.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'site-head',
      transformIndexHtml: (html) => ({
        html: html.replace(/<title>[^<]*<\/title>/, `<title>${TITLE}</title>`),
        tags: headTags({ data: HOME_DATA }).map(tag => ({ ...tag, injectTo: 'head' }))
      })
    },
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // main.jsx does it, once somebody is signed in
      workbox: {
        // Cache all static assets
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5 MB
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,ttf,eot}'],
        // Runtime caching for external resources
        runtimeCaching: [
          {
            // The fiddle that plays the sheet music
            urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith('/fiddle/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'fiddle-cache',
              expiration: { maxEntries: 20 },
              cacheableResponse: { statuses: [200] }
            }
          },
          {
            // Cache Supabase API responses (stale-while-revalidate)
            urlPattern: /^https:\/\/.*\.supabase\.co\/rest\/v1\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'supabase-api-cache',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 // 24 hours
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // Cache Supabase storage (stems, audio files)
            urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'supabase-storage-cache',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24 * 7 // 7 days
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // Cache Google Fonts
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365 // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      },
      manifest: {
        name: 'THE FOLK',
        short_name: 'THE FOLK',
        description: 'Songs and tunes to learn, play and share',
        theme_color: '#3b82f6',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      }
    })
  ],
})
