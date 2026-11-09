import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { highriseRemote } from '../../plugin'

export default defineConfig({
  plugins: [vue(), highriseRemote({ hostOrigins: ['https://app.gohighlevel.com'] })],
  resolve: {
    alias: { '@gohighlevel/highrise-remote/vue': fileURLToPath(new URL('../../../vue/index.ts', import.meta.url)) },
  },
})
