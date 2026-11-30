import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { build, createServer, type InlineConfig, type Logger, type ResolvedConfig, type ViteDevServer } from 'vite'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { highriseRemote, SANDBOX_DIR, WORKER_ENTRY_ID } from './plugin'
import { RELAY_SCRIPT } from './relayScript.generated'

const HERE = dirname(fileURLToPath(import.meta.url))
const FIXTURE = join(HERE, '__fixtures__/app')
const OUTPUT = resolve(HERE, '../../.test-output')
const ALIAS = { '@gohighlevel/highrise-remote/vue': join(HERE, '../vue/index.ts') }

afterAll(() => rmSync(OUTPUT, { recursive: true, force: true }))

function inline(outDir: string, extra: Partial<InlineConfig> = {}): InlineConfig {
  return {
    root: FIXTURE,
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: ALIAS },
    plugins: [vue(), highriseRemote()],
    build: { outDir: join(OUTPUT, outDir), emptyOutDir: true, minify: false },
    ...extra,
  }
}

const read = (outDir: string, file: string) => readFileSync(join(OUTPUT, outDir, file), 'utf8')

describe('highriseRemote build', () => {
  it('emits the sandbox page, the relay and the app worker next to the normal build', { timeout: 30_000 }, async () => {
    await build(inline('inline'))

    expect(existsSync(join(OUTPUT, 'inline/index.html'))).toBe(true)
    expect(readdirSync(join(OUTPUT, 'inline', SANDBOX_DIR)).sort()).toEqual(['relay.js', 'sandbox.html', 'worker.js'])
    expect(read('inline', '__sdk/relay.js')).toBe(RELAY_SCRIPT)

    const html = read('inline', '__sdk/sandbox.html')
    expect(html).toContain('<script src="./relay.js"')
    expect(html).toContain(`content="default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'none'"`)
    expect(html).not.toContain('data-host-origins')
  })

  it('builds the worker as one self-contained script with hl-* tags as custom elements', async () => {
    const worker = read('inline', '__sdk/worker.js')
    expect(worker).not.toMatch(/^\s*(import|export)\s/m)
    expect(worker).not.toContain('process.env')
    expect(worker).toMatch(/createElementBlock\)?\("hl-stack"/)
    expect(worker).toMatch(/["<]hl-future-tag/)
    expect(worker).not.toMatch(/resolveComponent\)?\("hl-/)
    expect(worker).toContain('remote-root')
  })

  it('leaves app styles out of the worker: the host styles HighRise', () => {
    expect(readdirSync(join(OUTPUT, 'inline', SANDBOX_DIR)).some((file) => file.endsWith('.css'))).toBe(false)
  })

  it('works from a vite.config file and writes the allowed host origins into the sandbox page', { timeout: 30_000 }, async () => {
    await build({
      root: FIXTURE,
      configFile: join(FIXTURE, 'vite.config.ts'),
      logLevel: 'silent',
      build: { outDir: join(OUTPUT, 'config-file'), emptyOutDir: true },
    })
    expect(read('config-file', '__sdk/sandbox.html')).toContain('data-host-origins="https://app.gohighlevel.com"')
    expect(read('config-file', '__sdk/worker.js')).toMatch(/[`"']hl-button[`"']/)
  })

  it('fails clearly when the remote entry is missing', async () => {
    await expect(build(inline('missing', { plugins: [vue(), highriseRemote({ entry: 'src/nope.ts' })] }))).rejects.toThrow(
      /entry src\/nope.ts/,
    )
  })
})

describe('highriseRemote options', () => {
  it('refuses host origins that are not plain origins', () => {
    expect(() => highriseRemote({ hostOrigins: ['https://app.gohighlevel.com/path'] })).toThrow(/origin/)
    expect(() => highriseRemote({ hostOrigins: ['not a url'] })).toThrow(/origin/)
  })

  it('warns when @vitejs/plugin-vue is missing instead of failing', () => {
    const plugin = highriseRemote()
    const warn = vi.fn()
    const hook = plugin.configResolved as (config: ResolvedConfig) => void
    hook({ plugins: [], root: FIXTURE, logger: { warn } as unknown as Logger, command: 'serve' } as unknown as ResolvedConfig)
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/isCustomElement/))
  })

  it('warns on a build without hostOrigins: any page could then start the sandbox (security finding F1)', () => {
    const warn = vi.fn()
    const hook = highriseRemote().configResolved as (config: ResolvedConfig) => void
    hook({ plugins: [], root: FIXTURE, logger: { warn } as unknown as Logger, command: 'build', build: {} } as unknown as ResolvedConfig)
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/hostOrigins is not set.*any page/s))
  })

  it('does not warn when hostOrigins is set, or in the dev server', () => {
    const warn = vi.fn()
    const withOrigins = highriseRemote({ hostOrigins: ['https://app.gohighlevel.com'] }).configResolved as (config: ResolvedConfig) => void
    withOrigins({ plugins: [], root: FIXTURE, logger: { warn } as unknown as Logger, command: 'build', build: {} } as unknown as ResolvedConfig)
    const dev = highriseRemote().configResolved as (config: ResolvedConfig) => void
    dev({ plugins: [], root: FIXTURE, logger: { warn } as unknown as Logger, command: 'serve' } as unknown as ResolvedConfig)
    expect(warn).not.toHaveBeenCalledWith(expect.stringMatching(/hostOrigins/))
  })

  it('imports the DOM polyfill before the app entry', async () => {
    const plugin = highriseRemote()
    const hook = plugin.configResolved as (config: ResolvedConfig) => void
    hook({ plugins: [], root: FIXTURE, logger: { warn: vi.fn() } as unknown as Logger, command: 'build' } as unknown as ResolvedConfig)
    const load = plugin.load as (id: string) => string | undefined
    const code = load(`\0${WORKER_ENTRY_ID}`) ?? ''
    expect(code.indexOf('@remote-dom/core/polyfill')).toBeGreaterThan(-1)
    expect(code.indexOf('@remote-dom/core/polyfill')).toBeLessThan(code.indexOf('src/main.ts'))
  })
})

describe('highriseRemote dev server', () => {
  let server: ViteDevServer | undefined

  afterAll(async () => {
    await server?.close()
  })

  it('serves the sandbox page, the relay and a worker module', { timeout: 30_000 }, async () => {
    server = await createServer({ ...inline('dev'), server: { port: 0, strictPort: false, hmr: false } })
    await server.listen()
    const base = server.resolvedUrls?.local[0] ?? ''

    for (const path of ['__sdk/sandbox', '__sdk/sandbox.html']) {
      const response = await fetch(new URL(path, base))
      expect(response.headers.get('content-type')).toMatch(/text\/html/)
      expect(await response.text()).toContain('./relay.js')
    }
    expect(await (await fetch(new URL('__sdk/relay.js', base))).text()).toBe(RELAY_SCRIPT)
    const worker = await fetch(new URL('__sdk/worker.js', base))
    expect(worker.headers.get('content-type')).toMatch(/javascript/)
    const code = await worker.text()
    expect(code).toMatch(/polyfill/)
    expect(code).toContain('/src/main.ts')

    const other = await fetch(new URL('src/main.ts', base))
    expect(other.status).toBe(200)
  })
})

describe('relay script', () => {
  it('is up to date with src/sandbox/relay.ts (run npm run build:relay)', { timeout: 30_000 }, async () => {
    // @ts-expect-error -- plain JavaScript build script without type declarations
    const { buildRelayScript } = (await import('../../scripts/build-relay.mjs')) as { buildRelayScript(): Promise<string> }
    expect(await buildRelayScript()).toBe(RELAY_SCRIPT)
  })
})
