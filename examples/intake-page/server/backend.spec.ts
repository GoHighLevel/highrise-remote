import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { APPOINTMENTS, createBackend, isStubSsoPayload } from './backend.ts'

const payload = (data: unknown) => `stub-sso.${Buffer.from(JSON.stringify(data)).toString('base64')}`

function signIn(backend: ReturnType<typeof createBackend>): string {
  const answer = backend.handle({ method: 'POST', path: '/auth/sso', body: JSON.stringify({ ssoPayload: payload({ userId: 'u1' }) }) })
  assert.equal(answer?.status, 200)
  const { token } = answer.body as { token: string }
  return token
}

describe('example backend', () => {
  it('accepts only well-formed stand-in SSO payloads', () => {
    assert.equal(isStubSsoPayload(payload({ userId: 'u1' })), true)
    assert.equal(isStubSsoPayload(payload({ user: 'u1' })), false)
    assert.equal(isStubSsoPayload('stub-sso.not-base64-json'), false)
    assert.equal(isStubSsoPayload('other'), false)
    assert.equal(isStubSsoPayload(42), false)
  })

  it('signs in with an SSO payload and returns a session', () => {
    const backend = createBackend()
    const answer = backend.handle({ method: 'POST', path: '/auth/sso', body: JSON.stringify({ ssoPayload: payload({ userId: 'u1' }) }) })
    assert.equal(answer?.status, 200)
    assert.equal((answer?.body as { expiresIn: number }).expiresIn, 300)
    assert.deepEqual(backend.handle({ method: 'GET', path: '/api/stats' })?.body, { signIns: 1, intakes: 0 })
  })

  it('refuses a bad SSO payload or malformed JSON', () => {
    const backend = createBackend()
    assert.equal(backend.handle({ method: 'POST', path: '/auth/sso', body: JSON.stringify({ ssoPayload: 'x' }) })?.status, 401)
    assert.equal(backend.handle({ method: 'POST', path: '/auth/sso', body: '{' })?.status, 401)
  })

  it('serves API routes only with a valid session', () => {
    const backend = createBackend()
    assert.equal(backend.handle({ method: 'GET', path: '/api/appointments' })?.status, 401)
    assert.equal(backend.handle({ method: 'GET', path: '/api/appointments', authorization: 'Bearer nope' })?.status, 401)
    const token = signIn(backend)
    const answer = backend.handle({ method: 'GET', path: '/api/appointments', authorization: `Bearer ${token}` })
    assert.deepEqual(answer, { status: 200, body: APPOINTMENTS })
    assert.equal(backend.handle({ method: 'GET', path: '/api/other', authorization: `Bearer ${token}` })?.status, 404)
  })

  it('saves an intake with a name', () => {
    const backend = createBackend()
    const authorization = `Bearer ${signIn(backend)}`
    assert.deepEqual(backend.handle({ method: 'POST', path: '/api/intake', authorization, body: JSON.stringify({ name: ' Ada ' }) }), {
      status: 201,
      body: { id: 'intake-1' },
    })
    assert.equal(backend.handle({ method: 'POST', path: '/api/intake', authorization, body: JSON.stringify({ name: '' }) })?.status, 400)
  })

  it('leaves other paths to the next handler', () => {
    assert.equal(createBackend().handle({ method: 'GET', path: '/index.html' }), null)
  })
})
