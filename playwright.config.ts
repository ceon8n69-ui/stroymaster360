import {defineConfig,devices} from '@playwright/test';
export default defineConfig({testDir:'e2e',timeout:180000,retries:0,workers:1,reporter:'list',
 use:{baseURL:'http://localhost:4173',...devices['iPhone 13'],browserName:'chromium',acceptDownloads:true,screenshot:'only-on-failure'},
 webServer:{command:'npx vite preview --port 4173 --strictPort',port:4173,reuseExistingServer:true},
 projects:[{name:'iphone-viewport',use:{...devices['iPhone 13'],browserName:'chromium'}},{name:'android-viewport',use:{...devices['Pixel 7']}}]});
