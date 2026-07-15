import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/hbase-11-hfile-structure/',
  server: {
    port: 54311,
  },
})
