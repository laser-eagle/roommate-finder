import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const { REGISTRATION_GATEWAY_URL } = loadEnv(mode, process.cwd(), 'REGISTRATION_')
  const gateway = REGISTRATION_GATEWAY_URL || 'http://127.0.0.1:3100'
  return {
    plugins: [react()],
    preview: { allowedHosts: ['roommatefinder.local'] },
    server: {
      proxy: {
        '^/api/geoip(?:/|\\?|$)': {
          target: gateway,
          rewrite: (path) => path.slice('/api'.length),
          bypass(request) {
            // Vite is the development edge. Forward only the peer it observed.
            delete request.headers['x-forwarded-for']
            const peer = request.socket.remoteAddress
            if (peer) request.headers['x-forwarded-for'] = peer
          },
        },
        '^/api/(?:registration|auth|account|profile)(?:/|\\?|$)': {
          target: gateway,
          rewrite: (path) => path.slice('/api'.length),
        },
      },
    },
  }
})
