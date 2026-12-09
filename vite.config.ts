import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const { VITE_BASE_PATH } = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    base: VITE_BASE_PATH?.trim() || './',
    plugins: [react(), tailwindcss()],
  }
})
