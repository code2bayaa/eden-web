import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [devtools(), tailwindcss(), tanstackStart(), viteReact()],
  server: {
    port: 3010,
    host: '0.0.0.0',
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 3010,
    allowedHosts: [
      'studio.uko-app.co.ke',
      'www.studio.uko-app.co.ke'
    ]
  }
})

export default config
