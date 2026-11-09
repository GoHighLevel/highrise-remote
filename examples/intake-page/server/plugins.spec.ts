import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, it } from 'node:test'
import { createBackend } from './backend.ts'
import { backendMiddleware, fakeContractVersion } from './plugins.ts'

type Transform = (code: string, id: string) => { code: string } | null

function transformOf(version: string | undefined): Transform {
  const plugin = fakeContractVersion(version)
  assert.equal(plugin.apply, 'build')
  return plugin.transform as unknown as Transform
}

const SDK_CHUNK = '/app/node_modules/@gohighlevel/highrise-remote/dist/chunks/src.js'

describe('fakeContractVersion', () => {
  it('rewrites the SDK contract version only when a version is set', () => {
    const code = 'var CONTRACT_VERSION = "1.0.0";'
    assert.equal(transformOf('9.0.0')(code, SDK_CHUNK)?.code, 'var CONTRACT_VERSION = "9.0.0";')
    assert.equal(transformOf(undefined)(code, SDK_CHUNK), null)
    assert.equal(transformOf('9.0.0')(code, '/app/src/main.ts'), null)
  })

  it('refuses a version that is not x.y.z', () => {
    assert.throws(() => fakeContractVersion('9'), /not x\.y\.z/)
  })
})

function request(method: string, url: string, body = ''): IncomingMessage {
  const emitter = new EventEmitter() as IncomingMessage
  Object.assign(emitter, { method, url, headers: {}, destroy: () => emitter })
  setImmediate(() => {
    if (body) emitter.emit('data', Buffer.from(body))
    emitter.emit('end')
  })
  return emitter
}

function response() {
  const sent = { status: 0, body: '', headers: {} as Record<string, string> }
  const res = {
    set statusCode(value: number) {
      sent.status = value
    },
    setHeader: (name: string, value: string) => void (sent.headers[name] = value),
    end: (body: string) => void (sent.body = body),
  } as unknown as ServerResponse
  return { res, sent }
}

describe('backendMiddleware', () => {
  it('answers backend paths as JSON', async () => {
    const { res, sent } = response()
    await new Promise<void>((resolve, reject) => {
      backendMiddleware(createBackend())(request('GET', '/api/stats?x=1'), res, (error?: unknown) => reject(error ?? new Error('passed on')))
      setTimeout(resolve, 20)
    })
    assert.equal(sent.status, 200)
    assert.equal(sent.headers['Content-Type'], 'application/json')
    assert.deepEqual(JSON.parse(sent.body), { signIns: 0, intakes: 0 })
  })

  it('reads POST bodies', async () => {
    const { res, sent } = response()
    await new Promise<void>((resolve, reject) => {
      backendMiddleware(createBackend())(request('POST', '/auth/sso', '{"ssoPayload":"bad"}'), res, (error?: unknown) => reject(error ?? new Error('passed on')))
      setTimeout(resolve, 20)
    })
    assert.equal(sent.status, 401)
  })

  it('passes other paths to the next middleware', async () => {
    const { res } = response()
    const passed = await new Promise<boolean>((resolve) => backendMiddleware(createBackend())(request('GET', '/__sdk/sandbox'), res, () => resolve(true)))
    assert.equal(passed, true)
  })
})
