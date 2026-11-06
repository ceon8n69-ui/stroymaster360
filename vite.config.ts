/// <reference types="vitest" />
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {VitePWA} from 'vite-plugin-pwa';
export default defineConfig({
  base:'./',
  plugins:[react(),VitePWA({registerType:'prompt',injectRegister:null,includeAssets:['fonts/*.ttf','icons/*.png'],
    manifest:{name:'СТРОЙМАСТЕР 360',short_name:'Строймастер',description:'Сметы, замеры, чертежи и расчёт материалов',lang:'ru',start_url:'./',scope:'./',display:'standalone',orientation:'any',background_color:'#F1EFEA',theme_color:'#F4660F',
      icons:[{src:'icons/icon-192.png',sizes:'192x192',type:'image/png'},{src:'icons/icon-512.png',sizes:'512x512',type:'image/png'},{src:'icons/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}]},
    workbox:{globPatterns:['**/*.{js,css,html,woff2,ttf,png,svg}'],maximumFileSizeToCacheInBytes:6*1024*1024,navigateFallback:'index.html'}})],
  build:{target:'es2020',chunkSizeWarningLimit:1500},
  test:{environment:'node',setupFiles:['tests/setup.ts'],include:['tests/**/*.test.ts']},
} as any);
