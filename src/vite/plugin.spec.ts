import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { build, createServer, type InlineConfig, type Logger, type ResolvedConfig, type ViteDevServer } from 'vite'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { highriseRemote, LAUNCH_TOKEN, SANDBOX_DIR, WORKER_ENTRY_ID } from './plugin'
import { RELAY_SCRIPT } from './relayScript.generated'

const HERE = dirname(fileURLToPath(import.meta.url))
const FIXTURE = join(HERE, '__fixtures__/app')
const OUTPUT = resolve(HERE, '../../.test-output')
const ALIAS = { '@gohighlevel/highrise-remote/vue': join(HERE, '../vue/index.ts') }
const HOST = 'https://app.gohighlevel.com'

afterAll(() => rmSync(OUTPUT, { recursive: true, force: true }))

function inline(outDir: string, extra: Partial<InlineConfig> = {}): InlineConfig {
  return {
    root: FIXTURE,
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: ALIAS },
    plugins: [vue(), highriseRemote({ hostOrigins: [HOST] })],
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
    expect(html).toContain(`data-host-origins="${HOST}"`)
  })

  it('emits a _headers file that limits who can embed the sandbox to the host origins (security finding F1)', () => {
    expect(read('inline', '_headers')).toBe(
      `/__sdk/sandbox\n  Content-Security-Policy: frame-ancestors ${HOST}\n` +
        `/__sdk/sandbox.html\n  Content-Security-Policy: frame-ancestors ${HOST}\n`,
    )
  })

  it('emits no _headers with launch-token: the hosting answers with frame-ancestors for the token\'s parent', { timeout: 30_000 }, async () => {
    await build(inline('launch', { plugins: [vue(), highriseRemote({ hostOrigins: [LAUNCH_TOKEN, HOST] })] }))
    expect(existsSync(join(OUTPUT, 'launch/_headers'))).toBe(false)
    expect(read('launch', '__sdk/sandbox.html')).toContain(`data-host-origins="${LAUNCH_TOKEN} ${HOST}"`)
  })

  it('writes the _headers rules under the app\'s base path', { timeout: 30_000 }, async () => {
    await build(inline('based', { base: '/my-app/' }))
    expect(read('based', '_headers')).toBe(
      `/my-app/__sdk/sandbox\n  Content-Security-Policy: frame-ancestors ${HOST}\n` +
        `/my-app/__sdk/sandbox.html\n  Content-Security-Policy: frame-ancestors ${HOST}\n`,
    )
  })

  it('writes no _headers for a relative base, and warns that the hosting must send frame-ancestors', { timeout: 30_000 }, async () => {
    const warn = vi.fn()
    const logger = { warn, warnOnce: warn, info: vi.fn(), error: vi.fn(), clearScreen: vi.fn(), hasWarned: false, hasErrorLogged: () => false } as unknown as Logger
    await build(inline('relative', { base: './', customLogger: logger, logLevel: 'warn' }))
    expect(existsSync(join(OUTPUT, 'relative/_headers'))).toBe(false)
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/relative base.*frame-ancestors/s))
  })

  it('leaves an app\'s own _headers alone and warns instead', { timeout: 30_000 }, async () => {
    const publicDir = join(OUTPUT, 'own-headers-public')
    mkdirSync(publicDir, { recursive: true })
    writeFileSync(join(publicDir, '_headers'), '/*\n  X-Mine: 1\n')
    const warn = vi.fn()
    const logger = { warn, warnOnce: warn, info: vi.fn(), error: vi.fn(), clearScreen: vi.fn(), hasWarned: false, hasErrorLogged: () => false } as unknown as Logger
    await build(inline('own-headers', { publicDir, customLogger: logger, logLevel: 'warn' }))
    expect(read('own-headers', '_headers')).toBe('/*\n  X-Mine: 1\n')
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/_headers.*frame-ancestors/s))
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
    await expect(build(inline('missing', { plugins: [vue(), highriseRemote({ entry: 'src/nope.ts', hostOrigins: [HOST] })] }))).rejects.toThrow(
      /entry src\/nope.ts/,
    )
  })
})

describe('highriseRemote options', () => {
  it('refuses host origins that are not plain origins, and accepts launch-token', () => {
    expect(() => highriseRemote({ hostOrigins: ['https://app.gohighlevel.com/path'] })).toThrow(/origin/)
    expect(() => highriseRemote({ hostOrigins: ['not a url'] })).toThrow(/origin/)
    expect(() => highriseRemote({ hostOrigins: [LAUNCH_TOKEN] })).not.toThrow()
    expect(() => highriseRemote({ hostOrigins: ['https://*.marketplace.gohighlevel.site'] })).not.toThrow()
    expect(() => highriseRemote({ hostOrigins: ['https://*'] })).toThrow(/origin/)
    expect(() => highriseRemote({ hostOrigins: ['http://*.example.com'] })).toThrow(/origin/)
    expect(() => highriseRemote({ hostOrigins: ['https://*.example.com/x'] })).toThrow(/origin/)
  })

  it('warns when @vitejs/plugin-vue is missing instead of failing', () => {
    const plugin = highriseRemote()
    const warn = vi.fn()
    const hook = plugin.configResolved as (config: ResolvedConfig) => void
    hook({ plugins: [], root: FIXTURE, logger: { warn } as unknown as Logger, command: 'serve' } as unknown as ResolvedConfig)
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/isCustomElement/))
  })

  it.each([undefined, []])('fails a build without hostOrigins (%p): the sandbox would refuse every page (security finding F1)', (hostOrigins) => {
    const hook = highriseRemote(hostOrigins ? { hostOrigins } : {}).configResolved as (config: ResolvedConfig) => void
    expect(() =>
      hook({ plugins: [], root: FIXTURE, logger: { warn: vi.fn() } as unknown as Logger, command: 'build', build: {} } as unknown as ResolvedConfig),
    ).toThrow(/hostOrigins/)
  })

  it('fails a real vite build without hostOrigins', async () => {
    await expect(build(inline('no-origins', { plugins: [vue(), highriseRemote()] }))).rejects.toThrow(/hostOrigins/)
  })

  it('only warns in the dev server without hostOrigins, saying the sandbox will refuse every page', () => {
    const warn = vi.fn()
    const dev = highriseRemote().configResolved as (config: ResolvedConfig) => void
    dev({ plugins: [], root: FIXTURE, logger: { warn } as unknown as Logger, command: 'serve' } as unknown as ResolvedConfig)
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/hostOrigins is not set.*refuses every page/s))
  })

  it('does not warn about hostOrigins when it is set', () => {
    const warn = vi.fn()
    const withOrigins = highriseRemote({ hostOrigins: [HOST] }).configResolved as (config: ResolvedConfig) => void
    withOrigins({ plugins: [], root: FIXTURE, logger: { warn } as unknown as Logger, command: 'build', build: {} } as unknown as ResolvedConfig)
    expect(warn).not.toHaveBeenCalledWith(expect.stringMatching(/hostOrigins/))
  })

  it('imports the DOM polyfill before the app entry', async () => {
    const plugin = highriseRemote({ hostOrigins: [HOST] })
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
