import vue from '@vitejs/plugin-vue'
import { highriseRemote } from '@gohighlevel/highrise-remote/vite'
import { defineConfig } from 'vite'
import { fakeContractVersion, mockBackend } from './server/plugins.ts'

// HIGHRISE_FAKE_CONTRACT_VERSION=9.0.0 builds a worker that announces an unsupported contract (integration suite only).
export default defineConfig({
  plugins: [vue(), highriseRemote(), mockBackend(), fakeContractVersion(process.env.HIGHRISE_FAKE_CONTRACT_VERSION)],
})
