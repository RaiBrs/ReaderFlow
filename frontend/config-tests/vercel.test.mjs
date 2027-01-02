import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import test from 'node:test'

const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'))

test('bloqueia enquadramento externo em todas as páginas publicadas', () => {
  const rule = config.headers.find(rule => rule.source === '/(.*)')
  assert.ok(rule, 'A proteção precisa cobrir também a página de login')
  const headers = new Map(rule.headers.map(header => [header.key.toLowerCase(), header.value]))
  assert.match(headers.get('content-security-policy'), /(?:^|;)\s*frame-ancestors\s+'none'\s*(?:;|$)/)
  assert.equal(headers.get('x-frame-options'), 'DENY')
  assert.equal(headers.get('x-content-type-options'), 'nosniff')
  assert.equal(headers.get('referrer-policy'), 'strict-origin-when-cross-origin')
  const reportOnly = headers.get('content-security-policy-report-only').split('; ')
  for (const directive of ["default-src 'self'", "script-src 'self'", "object-src 'none'", "base-uri 'none'",
    "form-action 'self' https://accounts.google.com"]) {
    assert.ok(reportOnly.includes(directive), directive)
  }
})
