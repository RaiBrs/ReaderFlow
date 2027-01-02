import assert from 'node:assert/strict'
import test from 'node:test'
import middleware, { config } from '../middleware.js'

test('o proxy substitui os cabeçalhos do cliente e preserva o formulário de cadastro', t => {
  const previous = process.env.READERFLOW_LOGIN_PROXY_KEY
  t.after(() => {
    if (previous === undefined) delete process.env.READERFLOW_LOGIN_PROXY_KEY
    else process.env.READERFLOW_LOGIN_PROXY_KEY = previous
  })
  const url = 'https://readerflow.vercel.app/api/oauth2/authorization/google'
  assert.equal(config.matcher, new URL(url).pathname)
  const request = new Request(url, {
    method: 'POST',
    headers: {
      'x-real-ip': '192.0.2.1',
      'X-ReaderFlow-Client-IP': '192.0.2.2',
      'X-ReaderFlow-Proxy-Key': 'client-value',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'termsAccepted=true',
  })
  delete process.env.READERFLOW_LOGIN_PROXY_KEY
  assert.equal(middleware(request).status, 503)
  process.env.READERFLOW_LOGIN_PROXY_KEY = 'test-only'
  assert.equal(middleware(new Request(url)).status, 503)
  const response = middleware(request)
  assert.equal(response.headers.get('x-middleware-next'), '1')
  assert.equal(response.headers.get('x-middleware-request-x-readerflow-client-ip'), '192.0.2.1')
  assert.equal(response.headers.get('x-middleware-request-x-readerflow-proxy-key'), 'test-only')
  assert.equal(response.headers.get('x-readerflow-proxy-key'), null)
  assert.equal(request.bodyUsed, false)
})
