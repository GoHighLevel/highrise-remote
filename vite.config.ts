import { builtinModules } from 'node:module'
import { defineConfig } from 'vite'

/**
 * Library build. Peers and runtime dependencies stay imports; the contract
 * (`@gohighlevel/highrise-remote-contract`) is bundled in, so consumers never install it (D3).
 */
const external = [
  /^vue($|\/)/,
  /^vue-router($|\/)/,
  /^vue-i18n($|\/)/,
  /^@remote-dom\/core($|\/)/,
  /^@quilted\/threads($|\/)/,
  /^vite($|\/)/,
  /^node:/,
  ...builtinModules,
]

export default defineConfig({
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    minify: false,
    lib: {
      entry: {
        index: 'src/index.ts',
        vue: 'src/vue/index.ts',
        'vue-i18n': 'src/vue/i18n.ts',
        vite: 'src/vite/index.ts',
      },
      formats: ['es'],
    },
    rollupOptions: {
      external,
      output: { chunkFileNames: 'chunks/[name]-[hash].js' },
    },
  },
})
