import { ipAddress, rewrite } from '@vercel/functions'

export const config = { matcher: '/api/:path*' }

const productionOrigin = 'https://readerflow-api.onrender.com'
const googleLogin = '/api/oauth2/authorization/google'

function apiOrigin() {
  if (process.env.VERCEL_ENV === 'production') return productionOrigin
  if (process.env.VERCEL_ENV !== 'preview') return null

  // Um preview sem destino próprio deve falhar antes de encaminhar cookies ou a chave.
  const value = process.env.READERFLOW_PREVIEW_API_ORIGIN
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.origin === productionOrigin || url.href !== url.origin + '/') {
      return null
    }
    return url.origin
  } catch {
    return null
  }
}

export default function middleware(request) {
  const origin = apiOrigin()
  if (!origin) return new Response('API indisponível.', { status: 503 })

  const source = new URL(request.url)
  const target = new URL(origin)
  target.pathname = source.pathname
  target.search = source.search
  if (source.pathname !== googleLogin) return rewrite(target)

  const address = ipAddress(request)
  const key = process.env.READERFLOW_LOGIN_PROXY_KEY
  if (!address || !key) return new Response('Login indisponível.', { status: 503 })

  // Substitui os valores enviados pelo navegador e encaminha a chave apenas ao servidor.
  const headers = new Headers(request.headers)
  headers.set('X-ReaderFlow-Client-IP', address)
  headers.set('X-ReaderFlow-Proxy-Key', key)
  return rewrite(target, { request: { headers } })
}
