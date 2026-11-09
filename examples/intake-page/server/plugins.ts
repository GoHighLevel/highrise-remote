// Vite plugins for the example only: the stand-in backend, and a test switch that fakes the guest's contract version.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect, Plugin } from 'vite'
import { BACKEND_PATHS, createBackend, type Backend } from './backend.ts'

const MAX_BODY_BYTES = 64 * 1024

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

/** Connect middleware that answers {@link BACKEND_PATHS} from `backend` and passes everything else on. */
export function backendMiddleware(backend: Backend): Connect.NextHandleFunction {
  return (request: IncomingMessage, response: ServerResponse, next: Connect.NextFunction) => {
    const path = (request.url ?? '').split('?')[0] ?? ''
    if (!BACKEND_PATHS.some((prefix) => path === prefix || path.startsWith(prefix))) return next()
    const method = request.method ?? 'GET'
    const body = method === 'POST' ? readBody(request) : Promise.resolve('')
    body
      .then((text) => {
        const answer = backend.handle({ method, path, authorization: request.headers.authorization, body: text })
        if (!answer) return next()
        response.statusCode = answer.status
        response.setHeader('Content-Type', 'application/json')
        response.end(JSON.stringify(answer.body))
      })
      .catch((error: unknown) => next(error))
  }
}

/** Serves the stand-in backend from `vite` dev and `vite preview`, on the app's own origin. */
export function mockBackend(): Plugin {
  const backend = createBackend()
  return {
    name: 'example-mock-backend',
    configureServer: (server) => void server.middlewares.use(backendMiddleware(backend)),
    configurePreviewServer: (server) => void server.middlewares.use(backendMiddleware(backend)),
  }
}

const CONTRACT_VERSION_DECLARATION = /\bCONTRACT_VERSION = "\d+\.\d+\.\d+"/

/**
 * Test switch for the version-mismatch scenario: rewrites the guest SDK's `CONTRACT_VERSION` to `version`, so the
 * built worker announces a contract the host does not support. Applies to builds only (the dev server pre-bundles
 * dependencies without plugins), which is how the suite serves this scenario.
 */
export function fakeContractVersion(version: string | undefined): Plugin {
  if (version !== undefined && !/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`fakeContractVersion: "${version}" is not x.y.z`)
  return {
    name: 'example-fake-contract-version',
    apply: 'build',
    transform(code, id) {
      if (!version || !id.includes('@gohighlevel/highrise-remote/dist/') || !CONTRACT_VERSION_DECLARATION.test(code)) return null
      return { code: code.replace(CONTRACT_VERSION_DECLARATION, `CONTRACT_VERSION = ${JSON.stringify(version)}`), map: null }
    },
  }
}
