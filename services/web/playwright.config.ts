import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4317'

export default defineConfig({
  testDir: './tests',
  outputDir: '../../.temp/web-navigation-tests',
  use: { baseURL },
  webServer: {
    command: 'npm run build && node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4317 --strictPort',
    url: baseURL,
  },
})
