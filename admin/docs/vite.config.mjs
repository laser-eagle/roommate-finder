import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const local = path => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  root: local('./ui/'),
  publicDir: local('./.temp/public/'),
  build: {
    outDir: local('./dist/'),
    emptyOutDir: true,
  },
})
