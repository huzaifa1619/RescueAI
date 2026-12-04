import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: { include: ['pixi.js'] },
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
  },
})
