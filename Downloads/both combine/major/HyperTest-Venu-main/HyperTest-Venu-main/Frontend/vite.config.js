import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  define: { __DEV_SERVER__: JSON.stringify(command === 'serve') },
  plugins: [react()],
  server: {
  headers: {
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups"
  }
},
}))
