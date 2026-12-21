export interface Book {
  id: string
  title: string
  author: string | null
  totalPages: number
  currentPage: number
  remainingPages: number
  progressPercent: number
  status: 'QUERO_LER' | 'LENDO' | 'CONCLUIDO'
}

export class SessionExpired extends Error {}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Não foi possível concluir a operação.'
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isBook(value: unknown): value is Book {
  return isObject(value) && typeof value.id === 'string' && typeof value.title === 'string'
    && (value.author === null || typeof value.author === 'string')
    && Number.isInteger(value.totalPages) && Number.isInteger(value.currentPage)
    && Number.isInteger(value.remainingPages) && Number.isInteger(value.progressPercent)
    && (value.status === 'LENDO' || value.status === 'QUERO_LER' || value.status === 'CONCLUIDO')
}

async function request(path: string, options: RequestInit = {}): Promise<unknown> {
  let response: Response
  try {
    response = await fetch('/api' + path, options)
  } catch {
    throw new Error('Falha de conexão. Verifique sua rede e tente novamente.')
  }

  if (response.status === 401) {
    if (path === '/auth/login') throw new Error('E-mail ou senha inválidos.')
    throw new SessionExpired('Sua sessão expirou. Entre novamente.')
  }
  if (response.status === 403) throw new Error('A sessão mudou. Recarregue a página.')
  if (response.status >= 500) throw new Error('Serviço indisponível. Tente novamente em instantes.')
  if (response.status === 204) return

  const data: unknown = await response.json().catch(() => {
    throw new Error('A API retornou uma resposta inválida.')
  })
  if (!response.ok) {
    if (isObject(data) && typeof data.detail === 'string') throw new Error(data.detail)
    throw new Error('Não foi possível concluir a operação. Verifique os dados.')
  }
  return data
}

async function write(path: string, body?: object, method = 'POST') {
  // O Spring renova o token no login. Cada escrita usa o token da sessão atual.
  const csrf = await request('/auth/csrf')
  if (!isObject(csrf) || typeof csrf.headerName !== 'string' || typeof csrf.token !== 'string') {
    throw new Error('Falha ao validar a sessão. Recarregue a página.')
  }
  return request(path, {
    method,
    headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
    body: JSON.stringify(body),
  })
}

export async function login(email: string, password: string) {
  await write('/auth/login', { email, password })
}

export async function register(email: string, password: string) {
  await write('/auth/register', { email, password })
}

export async function logout() {
  await write('/auth/logout')
}

export async function listBooks() {
  const data = await request('/books')
  if (!Array.isArray(data) || !data.every(isBook)
    || data.some(book => !book.id.trim() || !book.title.trim())
    || new Set(data.map(book => book.id)).size !== data.length) {
    throw new Error('Lista de livros inválida.')
  }
  return data
}

export async function deleteBook(id: string) {
  const result = await write('/books/' + encodeURIComponent(id), undefined, 'DELETE')
  if (result !== undefined) throw new Error('A API não confirmou a exclusão.')
}

export async function addBook(title: string, author: string, totalPages: number) {
  const book = await write('/books', { title, author: author || null, totalPages })
  if (!isBook(book)) throw new Error('A API retornou um livro inválido.')
  return book
}

export async function updatePage(id: string, currentPage: number) {
  const book = await write('/books/' + encodeURIComponent(id) + '/progress', { currentPage }, 'PATCH')
  if (!isBook(book)) throw new Error('A API retornou um livro inválido.')
  return book
}

export async function updateBook(id: string, title: string, author: string, totalPages: number) {
  const book = await write('/books/' + encodeURIComponent(id), { title, author: author || null, totalPages }, 'PATCH')
  if (!isBook(book)) throw new Error('A API retornou um livro inválido.')
  return book
}
