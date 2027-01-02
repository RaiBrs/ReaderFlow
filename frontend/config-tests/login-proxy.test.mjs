import assert from 'node:assert/strict'
import test from 'node:test'
import middleware, { config } from '../middleware.js'

const production = 'https://readerflow-api.onrender.com'
const preview = 'https://readerflow-test.example'
const login = '/api/oauth2/authorization/google'

function configure(t, environment, origin) {
  const keys = ['VERCEL_ENV', 'READERFLOW_PREVIEW_API_ORIGIN', 'READERFLOW_LOGIN_PROXY_KEY']
  const previous = keys.map(key => process.env[key])
  t.after(() => {
    keys.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key]
      else process.env[key] = previous[index]
    })
  })
  process.env.VERCEL_ENV = environment
  if (origin) process.env.READERFLOW_PREVIEW_API_ORIGIN = origin
  else delete process.env.READERFLOW_PREVIEW_API_ORIGIN
  process.env.READERFLOW_LOGIN_PROXY_KEY = 'test-only'
}

test('o proxy substitui os cabeçalhos do cliente e preserva o formulário de cadastro', t => {
  configure(t, 'production', preview)
  const url = 'https://readerflow.vercel.app' + login
  assert.equal(config.matcher, '/api/:path*')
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
  assert.equal(response.headers.get('x-middleware-rewrite'), production + login)
  assert.equal(response.headers.get('x-middleware-request-x-readerflow-client-ip'), '192.0.2.1')
  assert.equal(response.headers.get('x-middleware-request-x-readerflow-proxy-key'), 'test-only')
  assert.equal(response.headers.get('x-readerflow-proxy-key'), null)
  assert.equal(request.bodyUsed, false)
})

test('o preview usa a API de teste e preserva a consulta do retorno do Google', t => {
  configure(t, 'preview', preview)
  const path = '/api/login/oauth2/code/google?code=abc&state=x%2By'
  const response = middleware(new Request('https://preview.example' + path))
  assert.equal(response.headers.get('x-middleware-rewrite'), preview + path)
  assert.equal(response.headers.get('x-middleware-request-x-readerflow-proxy-key'), null)
  const start = middleware(new Request('https://preview.example' + login, {
    headers: { 'x-real-ip': '192.0.2.10' },
  }))
  assert.equal(start.headers.get('x-middleware-rewrite'), preview + login)
  assert.equal(start.headers.get('x-middleware-request-x-readerflow-proxy-key'), 'test-only')
})

test('um preview sem origem segura nunca encaminha à produção', t => {
  configure(t, 'preview')
  const request = new Request('https://preview.example/api/books')
  assert.equal(middleware(request).status, 503)
  for (const origin of [production, production + '/', 'http://test.example', 'invalid', preview + '/api']) {
    process.env.READERFLOW_PREVIEW_API_ORIGIN = origin
    const response = middleware(request)
    assert.equal(response.status, 503)
    assert.equal(response.headers.get('x-middleware-rewrite'), null)
  }
  delete process.env.VERCEL_ENV
  assert.equal(middleware(request).status, 503)
})
