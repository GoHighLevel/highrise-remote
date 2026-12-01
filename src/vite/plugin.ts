// The Vite plugin for remote apps. Add it next to @vitejs/plugin-vue; it
// - tells Vue's template compiler that `hl-*` tags and `remote-root` are custom elements (remote elements),
// - builds the app entry into `__sdk/worker.js`: one self-contained script with the DOM polyfill loaded first,
// - emits `__sdk/sandbox.html` (the page the CRM loads in a hidden iframe) and `__sdk/relay.js` (its script),
// - serves the same three files from the dev server.
import { existsSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, type InlineConfig, type Plugin, type PluginOption, type ResolvedConfig } from 'vite'
import { isRemoteElementTag } from './tags'
import { RELAY_SCRIPT } from './relayScript.generated'
import { LAUNCH_TOKEN } from '../sandbox/relay'

export { LAUNCH_TOKEN }

/**
 * Folder of the sandbox files, relative to the build output and the dev server root.
 *
 * @example
 * ```ts
 * const sandboxUrl = new URL(`/${SANDBOX_DIR}/sandbox`, appUrl) // https://<app>/__sdk/sandbox
 * ```
 */
export const SANDBOX_DIR = '__sdk'
/** Id of the generated worker entry module (polyfill first, then the app entry). */
export const WORKER_ENTRY_ID = 'highrise-remote:worker-entry'

const RESOLVED_ENTRY_ID = `\0${WORKER_ENTRY_ID}`
const POLYFILL = '@remote-dom/core/polyfill'
const DEFAULT_ENTRIES = ['src/main.ts', 'src/main.js']
/** Marks the nested build that produces worker.js, so that build does not start another one. */
const WORKER_BUILD_FLAG = 'highriseRemoteWorkerBuild'
const SANDBOX_CSP = "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'none'"

/** Options for {@link highriseRemote}. */
export interface HighriseRemoteOptions {
  /** The file that calls `createRemoteApp`, relative to the Vite root. Defaults to `src/main.ts`, then `src/main.js`. */
  readonly entry?: string
  /**
   * Who may start the app. Required for `vite build` (security finding F1): the sandbox refuses every parent that is
   * not listed. Entries are CRM origins (for example `https://app.gohighlevel.com`, or `https://*.gohighlevel.com` for
   * its subdomains), and optionally `'launch-token'`
   * ({@link LAUNCH_TOKEN}): also accept the parent named by the launch token the CRM loads the sandbox with. Use
   * `'launch-token'` only on hosting that verifies the token and sends `frame-ancestors` for its parent (App Studio
   * does). With origins only, the build also writes a `_headers` file with the matching `frame-ancestors` header.
   */
  readonly hostOrigins?: readonly string[]
}

interface VueTemplateOptions {
  template?: { compilerOptions?: { isCustomElement?: (tag: string) => boolean } & Record<string, unknown> } & Record<string, unknown>
}

interface VuePluginApi {
  options?: VueTemplateOptions & Record<string, unknown>
}

/** `https://*.example.com`: every subdomain of example.com over https. */
const WILDCARD_ORIGIN = /^https:\/\/\*(\.[a-z0-9-]+){2,}$/

function checkOrigins(origins: readonly string[]): readonly string[] {
  for (const origin of origins) {
    if (origin === LAUNCH_TOKEN) continue
    if (origin.includes('*')) {
      if (!WILDCARD_ORIGIN.test(origin)) {
        throw new Error(`highriseRemote: hostOrigins must be origins like https://app.gohighlevel.com or https://*.gohighlevel.com, not "${origin}"`)
      }
      continue
    }
    let parsed: URL | undefined
    try {
      parsed = new URL(origin)
    } catch (error) {
      throw new Error(`highriseRemote: hostOrigins must be origins like https://app.gohighlevel.com, not "${origin}"`, {
        cause: error,
      })
    }
    if (parsed.origin !== origin) {
      throw new Error(`highriseRemote: hostOrigins must be origins like https://app.gohighlevel.com, not "${origin}"`)
    }
  }
  return origins
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

/**
 * A `_headers` file (Netlify, Cloudflare Pages and Workers static assets) sending `frame-ancestors` for the configured
 * origins on the sandbox page under Vite's absolute `base` (default `/`), or null when the hosting decides per launch
 * token, or there are no fixed origins.
 */
export function frameAncestorsHeaders(hostOrigins: readonly string[], base = '/'): string | null {
  if (hostOrigins.includes(LAUNCH_TOKEN)) return null
  if (hostOrigins.length === 0) return null
  const prefix = base.endsWith('/') ? base : `${base}/`
  const header = `  Content-Security-Policy: frame-ancestors ${hostOrigins.join(' ')}\n`
  return `${prefix}${SANDBOX_DIR}/sandbox\n${header}${prefix}${SANDBOX_DIR}/sandbox.html\n${header}`
}

/** The sandbox page. Its CSP is a meta tag; `frame-ancestors` can only be sent as a header by the hosting. */
export function sandboxHtml(hostOrigins: readonly string[]): string {
  const origins = hostOrigins.length ? ` data-host-origins="${escapeAttribute(hostOrigins.join(' '))}"` : ''
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">
    <title>HighRise remote sandbox</title>
  </head>
  <body>
    <script src="./relay.js"${origins}></script>
  </body>
</html>
`
}

/** Teaches @vitejs/plugin-vue that remote tags are custom elements, keeping any `isCustomElement` the app set. */
function patchVuePlugin(config: ResolvedConfig): void {
  const vuePlugin = config.plugins.find((plugin) => plugin.name === 'vite:vue') as (Plugin & { api?: VuePluginApi }) | undefined
  const api = vuePlugin?.api
  if (!api?.options) {
    config.logger.warn(
      '[highrise-remote] @vitejs/plugin-vue not found: set template.compilerOptions.isCustomElement for hl-* tags yourself.',
    )
    return
  }
  const options = api.options
  const previous = options.template?.compilerOptions?.isCustomElement
  api.options = {
    ...options,
    template: {
      ...options.template,
      compilerOptions: {
        ...options.template?.compilerOptions,
        isCustomElement: (tag: string) => isRemoteElementTag(tag) || (previous?.(tag) ?? false),
      },
    },
  }
}

async function flattenPlugins(plugins: PluginOption[] | undefined): Promise<Plugin[]> {
  const flat: Plugin[] = []
  for (const item of plugins ?? []) {
    const value = await item
    if (Array.isArray(value)) flat.push(...(await flattenPlugins(value)))
    else if (value) flat.push(value)
  }
  return flat
}

/**
 * Vite plugin for HighRise remote apps. Add it after `vue()` in `vite.config`:
 *
 * @example
 * ```ts
 * // vite.config.ts
 * import vue from '@vitejs/plugin-vue'
 * import { highriseRemote } from '@gohighlevel/highrise-remote/vite'
 * import { defineConfig } from 'vite'
 *
 * export default defineConfig({
 *   plugins: [vue(), highriseRemote({ hostOrigins: ['https://app.gohighlevel.com'] })],
 * })
 * ```
 *
 * `vite build` then also writes `dist/__sdk/sandbox.html`, `dist/__sdk/relay.js` and `dist/__sdk/worker.js`, and the
 * dev server serves them at `/__sdk/*`.
 */
export function highriseRemote(options: HighriseRemoteOptions = {}): Plugin {
  const hostOrigins = checkOrigins(options.hostOrigins ?? [])
  let config: ResolvedConfig | undefined
  let entry = ''
  let isWorkerBuild = false
  let userPlugins: Plugin[] = []

  const plugin: Plugin = {
    name: 'highrise-remote',

    async config(userConfig) {
      isWorkerBuild = (userConfig as Record<string, unknown>)[WORKER_BUILD_FLAG] === true
      userPlugins = (await flattenPlugins(userConfig.plugins)).filter((item) => item !== plugin)
    },

    configResolved(resolved) {
      config = resolved
      patchVuePlugin(resolved)
      const candidates = options.entry ? [options.entry] : DEFAULT_ENTRIES
      const found = candidates.map((file) => (isAbsolute(file) ? file : join(resolved.root, file))).find(existsSync)
      entry = found ?? ''
      if (hostOrigins.length === 0 && !isWorkerBuild && !resolved.build?.ssr) {
        const missing =
          "hostOrigins is not set, so the sandbox refuses every page. Set highriseRemote({ hostOrigins: ['https://app.gohighlevel.com'] }), " +
          "or include 'launch-token' when your hosting verifies launch tokens (see the README's Hosting requirements)."
        if (resolved.command === 'build') throw new Error(`highriseRemote: ${missing}`)
        resolved.logger.warn(`[highrise-remote] ${missing}`)
      }
    },

    resolveId(source, importer) {
      if (source === WORKER_ENTRY_ID) return RESOLVED_ENTRY_ID
      // Resolve the polyfill from this package, so it is found even when the app's node_modules do not hoist it.
      if (importer === RESOLVED_ENTRY_ID && source === POLYFILL) {
        return this.resolve(source, fileURLToPath(import.meta.url), { skipSelf: true })
      }
      return null
    },

    load(id) {
      if (id !== RESOLVED_ENTRY_ID) return undefined
      if (!entry) {
        throw new Error(
          `highriseRemote: entry ${options.entry ?? DEFAULT_ENTRIES.join(' or ')} not found; pass { entry } to point at the file that calls createRemoteApp`,
        )
      }
      // The polyfill must evaluate before Vue's runtime-dom, which reads `document` when it loads.
      return `import ${JSON.stringify(POLYFILL)}\nimport ${JSON.stringify(entry)}\n`
    },

    configureServer(server) {
      const base = server.config.base
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? '').split('?')[0] ?? ''
        if (path === `${base}${SANDBOX_DIR}/sandbox` || path === `${base}${SANDBOX_DIR}/sandbox.html`) {
          response.setHeader('Content-Type', 'text/html; charset=utf-8')
          response.end(sandboxHtml(hostOrigins))
          return
        }
        if (path === `${base}${SANDBOX_DIR}/relay.js`) {
          response.setHeader('Content-Type', 'text/javascript; charset=utf-8')
          response.end(RELAY_SCRIPT)
          return
        }
        if (path === `${base}${SANDBOX_DIR}/worker.js`) {
          server
            .transformRequest(WORKER_ENTRY_ID)
            .then((result) => {
              if (!result) throw new Error('highriseRemote: the worker entry produced no code')
              response.setHeader('Content-Type', 'text/javascript; charset=utf-8')
              response.end(result.code)
            })
            .catch(next)
          return
        }
        next()
      })
    },

    generateBundle: {
      // After Vite's own CSS plugin has added the stylesheet to the bundle.
      order: 'post',
      handler(_outputOptions, bundle) {
        if (isWorkerBuild) {
          // Styles cannot reach the CRM: the host renders HighRise with its own theme.
          for (const [fileName, item] of Object.entries(bundle)) {
            if (item.type === 'asset' && fileName.endsWith('.css')) {
              this.warn(`Dropped ${fileName}: remote apps cannot ship CSS; the CRM styles hl-* elements`)
              Reflect.deleteProperty(bundle, fileName)
            }
          }
          return
        }
        if (config?.command !== 'build' || config.build.ssr) return
        this.emitFile({ type: 'asset', fileName: `${SANDBOX_DIR}/sandbox.html`, source: sandboxHtml(hostOrigins) })
        this.emitFile({ type: 'asset', fileName: `${SANDBOX_DIR}/relay.js`, source: RELAY_SCRIPT })
        if (frameAncestorsHeaders(hostOrigins) && !config.base.startsWith('/')) {
          config.logger.warn(
            `[highrise-remote] With a relative base (${config.base}) the sandbox's URL path is not known at build time, ` +
              `so no _headers was written. Have your hosting send Content-Security-Policy: frame-ancestors ` +
              `${hostOrigins.join(' ')} on __sdk/sandbox.`,
          )
          return
        }
        const headers = frameAncestorsHeaders(hostOrigins, config.base)
        if (!headers) return
        const ownHeaders = '_headers' in bundle || (config.publicDir !== '' && existsSync(join(config.publicDir, '_headers')))
        if (ownHeaders) {
          config.logger.warn(
            '[highrise-remote] Your app ships its own _headers, so highrise-remote did not write one. Add this block to it so only ' +
              `the CRM can embed the sandbox (frame-ancestors):\n${headers}`,
          )
          return
        }
        this.emitFile({ type: 'asset', fileName: '_headers', source: headers })
      },
    },

    async closeBundle() {
      if (isWorkerBuild || !config || config.command !== 'build' || config.build.ssr) return
      if (!entry) this.error(`highriseRemote: entry ${options.entry ?? DEFAULT_ENTRIES.join(' or ')} not found`)
      const configFile = config.configFile ?? false
      const fromFile = configFile !== false
      const workerBuild: InlineConfig & Record<string, unknown> = {
        [WORKER_BUILD_FLAG]: true,
        configFile,
        root: config.root,
        mode: config.mode,
        ...(config.logLevel ? { logLevel: config.logLevel } : {}),
        publicDir: false,
        plugins: fromFile ? [] : [...userPlugins, highriseRemote(options)],
        resolve: { alias: config.resolve.alias },
        define: { 'process.env.NODE_ENV': JSON.stringify(config.isProduction ? 'production' : 'development') },
        build: {
          outDir: resolve(config.root, config.build.outDir, SANDBOX_DIR),
          emptyOutDir: false,
          copyPublicDir: false,
          sourcemap: config.build.sourcemap,
          minify: config.build.minify,
          target: 'es2022',
          lib: { entry: WORKER_ENTRY_ID, formats: ['iife'], name: 'highriseRemoteApp', fileName: () => 'worker.js' },
          rollupOptions: { input: WORKER_ENTRY_ID },
        },
      }
      await build(workerBuild)
    },
  }
  return plugin
}
