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

export class BookEditConflict extends Error {
  constructor(message: string, readonly current: Book) {
    super(message)
  }
}

// Apenas falhas transitórias permitem repetir a consulta inicial à biblioteca.
export class ServerUnavailable extends Error {}

export interface Highlight {
  id: string
  page: number | null
  content: string | null
}

export class HighlightEditConflict extends Error {
  constructor(message: string, readonly current: Highlight) {
    super(message)
  }
}

export interface HighlightEntry extends Highlight {
  bookId: string
  bookTitle: string
}

export interface HighlightLink {
  firstId: string
  secondId: string
}

export interface HighlightMap {
  id: string
  name: string
  bookId?: string | null
}

export class MapEditConflict extends Error {
  constructor(message: string, readonly current: HighlightMap) {
    super(message)
  }
}

function isMap(value: unknown): value is HighlightMap {
  return isObject(value) && typeof value.id === 'string' && typeof value.name === 'string'
    && (value.bookId == null || typeof value.bookId === 'string')
}

function isHighlight(value: unknown): value is Highlight {
  return isObject(value) && typeof value.id === 'string'
    && (value.page === null || Number.isInteger(value.page))
    && (value.content === null || typeof value.content === 'string')
}

function isEntry(value: unknown): value is HighlightEntry {
  return isObject(value) && typeof value.bookId === 'string'
    && typeof value.bookTitle === 'string' && isHighlight(value)
}

function isLink(value: unknown): value is HighlightLink {
  return isObject(value) && typeof value.firstId === 'string' && typeof value.secondId === 'string'
}

async function readList<T>(path: string, isItem: (value: unknown) => value is T, signal?: AbortSignal) {
  const result = await request(path, { signal })
  if (!Array.isArray(result) || !result.every(isItem)) throw new Error('Lista de destaques inválida.')
  return result
}

const highlightPath = (bookId: string) => '/books/' + encodeURIComponent(bookId) + '/highlights'

export function listHighlights(bookId: string, signal?: AbortSignal) {
  return readList(highlightPath(bookId), isHighlight, signal)
}

export function listHighlightEntries(signal?: AbortSignal) {
  return readList('/highlights', isEntry, signal)
}

export function listHighlightMaps(signal?: AbortSignal) {
  return readList('/highlight-maps', isMap, signal)
}

export async function saveHighlightMap(name: string, bookId: string, original: HighlightMap | null, current = original) {
  const path = '/highlight-maps' + (original ? '/' + encodeURIComponent(original.id) : '')
  let body: object = { name, bookId }
  if (original && current) {
    // O rascunho define os campos alterados. Só uma confirmação usa a versão mais recente.
    const changes: Partial<HighlightMap> = {}
    const expected: Partial<HighlightMap> = {}
    if (name !== original.name) {
      changes.name = name
      expected.name = current.name
    }
    if (bookId !== original.bookId) {
      changes.bookId = bookId
      expected.bookId = current.bookId ?? null
    }
    if (!Object.keys(changes).length) return current
    body = { ...changes, expected }
  }
  const map = await write(path, body, original ? 'PATCH' : 'POST')
  if (!isMap(map)) throw new Error('A API retornou um mapa inválido.')
  return map
}

export async function deleteHighlightMap(id: string) {
  await writeNoContent('/highlight-maps/' + encodeURIComponent(id), 'DELETE')
}

function linkPath(mapId: string) {
  return '/highlight-maps/' + encodeURIComponent(mapId) + '/links'
}

export async function getMapOverview(mapId: string, signal: AbortSignal) {
  const result = await request('/highlight-maps/' + encodeURIComponent(mapId) + '/overview', { signal })
  if (!isObject(result) || !Array.isArray(result.entries) || !result.entries.every(isEntry)
    || !Array.isArray(result.links) || !result.links.every(isLink) || typeof result.hasMore !== 'boolean') {
    throw new Error('A API retornou um mapa inválido.')
  }
  return { entries: result.entries, links: result.links, hasMore: result.hasMore }
}

type HighlightFields = Omit<Highlight, 'id'>

export async function saveHighlight(bookId: string, data: HighlightFields) {
  const result = await write(highlightPath(bookId), data)
  if (!isHighlight(result)) throw new Error('A API retornou um destaque inválido.')
  return result
}

export async function updateHighlight(bookId: string, original: Highlight, data: HighlightFields, current = original) {
  // O formulário mantém o rascunho original. Após um conflito, a confirmação usa a versão exibida.
  const changes: Partial<HighlightFields> = {}
  const expected: Partial<HighlightFields> = {}
  if (data.page !== original.page) {
    changes.page = data.page
    expected.page = current.page
  }
  if (data.content !== (original.content?.trim() || null)) {
    changes.content = data.content
    expected.content = current.content
  }
  if (Object.keys(changes).length === 0) return current
  const path = highlightPath(bookId) + '/' + encodeURIComponent(original.id)
  const result = await write(path, { ...changes, expected }, 'PATCH')
  if (!isHighlight(result)) throw new Error('A API retornou um destaque inválido.')
  return result
}

export async function deleteHighlight(bookId: string, id: string) {
  await writeNoContent(highlightPath(bookId) + '/' + encodeURIComponent(id), 'DELETE')
}

export async function changeLink(mapId: string, first: string, second: string, remove = false) {
  const path = linkPath(mapId) + '/' + encodeURIComponent(first) + '/' + encodeURIComponent(second)
  await writeNoContent(path, remove ? 'DELETE' : 'PUT')
}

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
  const controller = new AbortController()
  const signal = options.signal ? AbortSignal.any([controller.signal, options.signal]) : controller.signal
  const timer = setTimeout(() => controller.abort(), 30_000)
  const timeoutMessage = options.method && options.method !== 'GET'
    ? 'O servidor demorou a responder. Não foi possível confirmar a operação. Atualize a página antes de tentar novamente.'
    : 'O servidor demorou a responder. Ele pode estar iniciando. Tente novamente em instantes.'
  try {
    let response: Response
    try {
      response = await fetch('/api' + path, { ...options, signal })
    } catch (error) {
      if (options.signal?.aborted) throw error
      throw new ServerUnavailable(controller.signal.aborted
        ? timeoutMessage : 'Falha de conexão. Verifique sua rede e tente novamente.')
    }

    if (response.status === 401) {
      throw new SessionExpired('Sua sessão expirou. Entre novamente.')
    }
    if (response.status === 403) throw new Error('A sessão mudou. Recarregue a página.')
    if ([502, 503, 504].includes(response.status)) {
      throw new ServerUnavailable('Serviço indisponível. Tente novamente em instantes.')
    }
    if (response.status >= 500) throw new Error('Serviço indisponível. Tente novamente em instantes.')
    if (response.status === 204) return

    const data: unknown = await response.json().catch((error: unknown) => {
      if (options.signal?.aborted) throw error
      if (controller.signal.aborted) throw new ServerUnavailable(timeoutMessage)
      throw new Error('A API retornou uma resposta inválida.')
    })
    if (!response.ok) {
      if (response.status === 409 && isObject(data) && isBook(data.current)) {
        const message = typeof data.detail === 'string' ? data.detail : 'O livro foi alterado.'
        throw new BookEditConflict(message, data.current)
      }
      if (response.status === 409 && isObject(data) && isHighlight(data.current)) {
        const message = typeof data.detail === 'string' ? data.detail : 'O destaque foi alterado.'
        throw new HighlightEditConflict(message, data.current)
      }
      if (response.status === 409 && isObject(data) && isMap(data.current)) {
        const message = typeof data.detail === 'string' ? data.detail : 'O mapa foi alterado.'
        throw new MapEditConflict(message, data.current)
      }
      if (isObject(data) && typeof data.detail === 'string') throw new Error(data.detail)
      throw new Error('Não foi possível concluir a operação. Verifique os dados.')
    }
    return data
  } finally {
    // O prazo inclui a leitura do JSON, não apenas o recebimento dos cabeçalhos.
    clearTimeout(timer)
  }
}

export async function getSignupTerms(signal: AbortSignal) {
  const document = await request('/auth/terms', { signal })
  if (!isObject(document)
    || typeof document.version !== 'string' || !document.version.trim()
    || typeof document.terms !== 'string' || !document.terms.trim()
    || typeof document.privacy !== 'string' || !document.privacy.trim()) {
    throw new Error('Não foi possível ler os termos de uso.')
  }
  return { version: document.version, terms: document.terms, privacy: document.privacy }
}

export async function getCsrf() {
  // O Spring renova o token no login. Cada escrita usa o token da sessão atual.
  const csrf = await request('/auth/csrf')
  if (!isObject(csrf) || typeof csrf.headerName !== 'string' || typeof csrf.token !== 'string') {
    throw new Error('Falha ao validar a sessão. Recarregue a página.')
  }
  return { headerName: csrf.headerName, token: csrf.token, parameterName: csrf.parameterName }
}

async function write(path: string, body?: object, method = 'POST') {
  const csrf = await getCsrf()
  return request(path, {
    method,
    headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
    body: JSON.stringify(body),
  })
}

async function writeNoContent(path: string, method: 'DELETE' | 'PUT') {
  // request só retorna undefined quando o servidor responde com HTTP 204.
  const result = await write(path, undefined, method)
  if (result !== undefined) {
    throw new Error(method === 'DELETE' ? 'A API não confirmou a exclusão.' : 'A API não confirmou a conexão.')
  }
}

export async function logout() {
  await write('/auth/logout')
}

export async function listBooks(signal?: AbortSignal) {
  const data = await request('/books', { signal })
  if (!Array.isArray(data) || !data.every(isBook)
    || data.some(book => !book.id.trim() || !book.title.trim())
    || new Set(data.map(book => book.id)).size !== data.length) {
    throw new Error('Lista de livros inválida.')
  }
  return data
}

export async function getBook(id: string) {
  const book = await request('/books/' + encodeURIComponent(id))
  if (!isBook(book) || book.id !== id || !book.title.trim()) throw new Error('A API retornou um livro inválido.')
  return book
}

export async function deleteBook(id: string) {
  await writeNoContent('/books/' + encodeURIComponent(id), 'DELETE')
}

async function writeBook(path: string, body?: object, method: 'POST' | 'PATCH' = 'POST') {
  const book = await write(path, body, method)
  if (!isBook(book)) throw new Error('A API retornou um livro inválido.')
  return book
}

export function addBook(title: string, author: string, totalPages: number) {
  return writeBook('/books', { title, author: author || null, totalPages })
}

export function startReading(id: string) {
  return writeBook('/books/' + encodeURIComponent(id) + '/start')
}

export function updatePage(original: Book, currentPage: number) {
  return writeBook('/books/' + encodeURIComponent(original.id) + '/progress', {
    currentPage, expected: { currentPage: original.currentPage },
  }, 'PATCH')
}

export type BookPatch = Partial<Pick<Book, 'title' | 'author' | 'totalPages'>>

export function updateBook(original: Book, patch: BookPatch) {
  const expected: BookPatch = {}
  if (patch.title !== undefined) expected.title = original.title
  if (patch.author !== undefined) expected.author = original.author
  if (patch.totalPages !== undefined) expected.totalPages = original.totalPages
  return writeBook('/books/' + encodeURIComponent(original.id), { ...patch, expected }, 'PATCH')
}
