import { ipAddress, next } from '@vercel/functions'

export const config = { matcher: '/api/oauth2/authorization/google' }

export default function middleware(request) {
  const address = ipAddress(request)
  const key = process.env.READERFLOW_LOGIN_PROXY_KEY
  if (!address || !key) return new Response('Login indisponível.', { status: 503 })

  // Substitui os valores enviados pelo navegador e encaminha a chave apenas ao servidor.
  const headers = new Headers(request.headers)
  headers.set('X-ReaderFlow-Client-IP', address)
  headers.set('X-ReaderFlow-Proxy-Key', key)
  return next({ request: { headers } })
}
