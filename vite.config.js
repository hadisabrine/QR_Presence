import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const publicHost = env.VITE_PUBLIC_URL ? new URL(env.VITE_PUBLIC_URL).hostname : ''
  const allowedHosts = publicHost ? [publicHost] : []
  const proxy = {
    '/api': {
      target: 'http://127.0.0.1:8090',
      changeOrigin: true,
      ws: true,
    },
  }

  return {
    plugins: [vue()],
    server: {
      allowedHosts,
      proxy,
    },
    preview: {
      allowedHosts,
      proxy,
    },
  }
})
