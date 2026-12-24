const rawOrigin = process.env.READERFLOW_API_ORIGIN
if (!rawOrigin) throw new Error('Configure READERFLOW_API_ORIGIN no projeto da Vercel.')

const target = new URL(rawOrigin)
if (target.protocol !== 'https:' || target.username || target.password ||
    target.pathname !== '/' || target.search || target.hash) {
  throw new Error('READERFLOW_API_ORIGIN precisa ser uma origem HTTPS sem credenciais ou caminho.')
}

export const config = {
  framework: 'vite',
  installCommand: 'npm ci',
  buildCommand: 'npm run build',
  outputDirectory: 'dist',
  rewrites: [
    { source: '/api/:path*', destination: target.origin + '/api/:path*' },
  ],
}
