// Сборка одним HTML-файлом для быстрого просмотра, без service worker.
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {viteSingleFile} from 'vite-plugin-singlefile';
export default defineConfig({base:'./',plugins:[react(),viteSingleFile(),{name:'pwa-stub',resolveId(i){return i==='virtual:pwa-register'?'\0pwa':null;},load(i){return i==='\0pwa'?'export const registerSW=()=>()=>{};':null;}}],define:{'import.meta.env.VITE_SINGLE':'true'},build:{outDir:'dist-single',assetsInlineLimit:1e8,chunkSizeWarningLimit:1e5},publicDir:false});
