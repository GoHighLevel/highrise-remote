import vue from '@vitejs/plugin-vue'
import { highriseRemote } from '@gohighlevel/highrise-remote/vite'
import { defineConfig } from 'vite'
import { fakeContractVersion, mockBackend } from './server/plugins.ts'

// The host repo's playground frames this example from http://localhost:<E2E_PORT_BASE> (default 5180); a real app lists
// its CRM origins here instead. HIGHRISE_FAKE_CONTRACT_VERSION=9.0.0 builds a worker that announces an unsupported
// contract (integration suite only).
const playgroundOrigin = `http://localhost:${process.env.E2E_PORT_BASE ?? 5180}`

export default defineConfig({
  plugins: [
    vue(),
    highriseRemote({ hostOrigins: [playgroundOrigin] }),
    mockBackend(),
    fakeContractVersion(process.env.HIGHRISE_FAKE_CONTRACT_VERSION),
  ],
})
