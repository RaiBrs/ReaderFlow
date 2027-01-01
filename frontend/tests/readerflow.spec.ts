import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import type { Book } from '../src/api'

const reading: Book = {
  id: 'book-1', title: 'O Conde de Monte Cristo', author: 'Alexandre Dumas',
  totalPages: 1000, currentPage: 342, remainingPages: 658, progressPercent: 34, status: 'LENDO',
}
const completed: Book = {
  ...reading, id: 'book-2', title: 'Dom Casmurro',
  currentPage: 1000, remainingPages: 0, progressPercent: 100, status: 'CONCLUIDO',
}

interface ApiOptions {
  books?: Book[]
  authenticated?: boolean
  patchStatus?: number
  patchDelay?: boolean
  highlightPage?: number
  booksAfterLogin?: Book[]
}

// Cada teste tem sua própria sessão simulada. Requisições não previstas falham.
async function api(page: Page | BrowserContext, options: ApiOptions = {}) {
  let authenticated = options.authenticated ?? true
  let books = options.books ?? [reading, completed]
  let token = 'before-login'
  const writes: { method: string, path: string, body: unknown, csrf: string | undefined }[] = []

  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()
    if (path === '/api/auth/terms') {
      return route.fulfill({ json: { version: '2', terms: 'Termos de teste', privacy: 'Aviso de teste' } })
    }
    if (path === '/api/auth/csrf') {
      return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token } })
    }
    if (path === '/api/oauth2/authorization/google' && method === 'POST') {
      const form = new URLSearchParams(request.postData() ?? '')
      writes.push({ method, path, body: Object.fromEntries(form), csrf: form.get('_csrf') ?? undefined })
      if (form.get('_csrf') !== token) return route.fulfill({ status: 403 })
    } else if (method !== 'GET') {
      writes.push({ method, path, body: request.postDataJSON(), csrf: request.headers()['x-csrf-token'] })
      if (request.headers()['x-csrf-token'] !== token) return route.fulfill({ status: 403 })
    }
    if (path === '/api/oauth2/authorization/google') {
      authenticated = true
      if (options.booksAfterLogin) books = options.booksAfterLogin
      token = 'after-login'
      return route.fulfill({ status: 302, headers: { location: '/' } })
    }
    if (!authenticated) return route.fulfill({ status: 401 })
    if (path === '/api/auth/logout') {
      authenticated = false
      return route.fulfill({ status: 204 })
    }
    if (path === '/api/books' && method === 'GET') return route.fulfill({ json: books })
    if (path === '/api/books' && method === 'POST') {
      const body = request.postDataJSON()
      const created: Book = {
        ...reading, ...body, id: 'created-book', currentPage: 0,
        remainingPages: body.totalPages, progressPercent: 0, status: 'QUERO_LER',
      }
      books = [...books, created]
      return route.fulfill({ status: 201, json: created })
    }
    const target = books.find(book => {
      const base = '/api/books/' + book.id
      return path === base || path === base + '/progress' || path === base + '/start'
    })
    if (target && method === 'DELETE') {
      books = books.filter(book => book.id !== target.id)
      return route.fulfill({ status: 204 })
    }
    const starting = method === 'POST' && path.endsWith('/start')
    if (target && (method === 'PATCH' || starting)) {
      if (starting && target.currentPage === 0 && target.totalPages === 1) {
        return route.fulfill({ status: 409, json: { detail: 'O livro tem uma página.', current: target } })
      }
      const { expected, ...changes } = starting
        ? { currentPage: 1, expected: { currentPage: 0 } }
        : request.postDataJSON()
      const fields = Object.keys(changes) as (keyof Book)[]
      if (!fields.length || (expected !== undefined && (
        !expected || typeof expected !== 'object' || Array.isArray(expected)
        || Object.keys(expected).length !== fields.length || fields.some(field => !(field in expected))
      ))) return route.fulfill({ status: 400 })
      if (expected && fields.some(field => {
        const value = expected[field]
        if (field === 'author') return value !== null && typeof value !== 'string'
        if (field === 'title') return typeof value !== 'string'
        return !Number.isInteger(value)
      })) return route.fulfill({ status: 400 })
      if (expected && fields.some(field => expected[field] !== target[field])) {
        return route.fulfill({ status: 409, json: { detail: 'O livro foi alterado.', current: target } })
      }
      if (path.endsWith('/progress')) {
        if (options.patchDelay) await new Promise(resolve => setTimeout(resolve, 250))
        if (options.patchStatus) {
          return route.fulfill({ status: options.patchStatus, json: { detail: 'Página inválida.' } })
        }
      }
      const { title, author, totalPages, currentPage } = { ...target, ...changes }
      if (options.highlightPage && totalPages < options.highlightPage) {
        return route.fulfill({ status: 409, json: { detail: 'Há um destaque acima do novo total de páginas.' } })
      }
      const updated: Book = {
        ...target, title, author, totalPages, currentPage,
        remainingPages: totalPages - currentPage,
        progressPercent: Math.floor(100 * currentPage / totalPages),
        status: currentPage === totalPages ? 'CONCLUIDO' : currentPage ? 'LENDO' : 'QUERO_LER',
      }
      books = books.map(book => book.id === target.id ? updated : book)
      return route.fulfill({ json: updated })
    }
    throw new Error('Requisição inesperada: ' + method + ' ' + path)
  })
  return writes
}

test('simulação aceita PATCH antigo e distingue expected inválido de conflito', async ({ page }) => {
  await api(page)
  await page.goto('/')
  const statuses = await page.evaluate(async () => {
    const patch = async (body: object) => {
      const response = await fetch('/api/books/book-1', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': 'before-login' },
        body: JSON.stringify(body),
      })
      return response.status
    }
    return [
      await patch({ title: 'Edição antiga' }),
      await patch({ title: 'Edição nova', expected: {} }),
      await patch({ title: 'Edição nova', expected: { title: null } }),
      await patch({ title: 'Edição nova', expected: { title: 'Original' } }),
      await patch({ title: 'Edição nova', expected: { title: 'Edição antiga' } }),
    ]
  })
  expect(statuses).toEqual([200, 400, 400, 409, 200])
})

test('aguarda a inicialização e abre o login automaticamente quando o servidor responde', async ({ page }) => {
  await page.clock.install()
  let attempts = 0
  await page.route('**/api/books', () => { attempts++ })
  await page.goto('/')
  await expect(page.getByRole('status')).toHaveText('Carregando biblioteca…')
  await page.clock.fastForward(3_001)
  await expect(page.getByRole('status')).toHaveText('Iniciando servidor…')
  await expect(page.getByRole('button', { name: 'Cancelar espera' })).toBeVisible()
  await page.clock.fastForward(30_001)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(attempts).toBe(1)
  await page.route('**/api/books', route => route.fulfill({ status: 401 }))
  await page.clock.fastForward(5_001)
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  await expect(page.getByText('Iniciando servidor…')).toHaveCount(0)
})

test('espera várias tentativas sem sobrepor consultas e para quando a biblioteca carrega', async ({ page }) => {
  await page.clock.install()
  let attempts = 0
  await page.route('**/api/books', route => {
    attempts++
    if (attempts === 3) return route.fulfill({ json: [reading] })
  })
  await page.goto('/')
  await expect.poll(() => attempts).toBe(1)
  await page.clock.fastForward(29_000)
  expect(attempts).toBe(1)
  await page.clock.fastForward(1_001)
  await expect(page.getByRole('status')).toHaveText('Iniciando servidor…')
  await page.clock.fastForward(5_001)
  await expect.poll(() => attempts).toBe(2)
  await page.clock.fastForward(30_001)
  await page.clock.fastForward(5_001)
  await expect(page.getByRole('heading', { name: reading.title })).toBeVisible()
  await page.clock.fastForward(60_000)
  expect(attempts).toBe(3)
})

for (const pending of [true, false]) {
  test('cancelar espera interrompe ' + (pending ? 'a consulta pendente' : 'as próximas tentativas'), async ({ page }) => {
    await page.clock.install()
    let attempts = 0
    await page.route('**/api/books', route => {
      attempts++
      if (!pending) return route.fulfill({ status: 503 })
    })
    await page.goto('/')
    await expect.poll(() => attempts).toBe(1)
    await page.clock.fastForward(3_001)
    await expect(page.getByRole('button', { name: 'Cancelar espera' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancelar espera' }).click()
    await expect(page.getByRole('alert')).toHaveText('Espera cancelada.')
    await page.clock.fastForward(60_000)
    expect(attempts).toBe(1)
    await page.route('**/api/books', route => route.fulfill({ status: 401 }))
    await page.getByRole('button', { name: 'Tentar novamente' }).click()
    await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  })
}

test('uma sessão não autenticada abre o login sem repetir consultas', async ({ page }) => {
  await page.clock.install()
  let attempts = 0
  await page.route('**/api/books', route => { attempts++; return route.fulfill({ status: 401 }) })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  await page.clock.fastForward(60_000)
  expect(attempts).toBe(1)
})

test('limita os campos de livro na criação e na edição', async ({ page }) => {
  await api(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await page.getByRole('button', { name: 'Adicionar livro' }).click()
  await expect(page.getByLabel('Título', { exact: true })).toHaveAttribute('maxlength', '300')
  await expect(page.getByLabel('Autor (opcional)')).toHaveAttribute('maxlength', '200')
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await page.getByRole('button', { name: 'Editar livro ' + reading.title, exact: true }).click()
  await expect(page.getByLabel('Título', { exact: true })).toHaveAttribute('maxlength', '300')
  await expect(page.getByLabel('Autor (opcional)')).toHaveAttribute('maxlength', '200')
})

test('não repete uma gravação sem resposta e preserva o formulário após o prazo', async ({ page }) => {
  await page.clock.install()
  await api(page)
  let attempts = 0
  await page.route('**/api/books', async route => {
    if (route.request().method() === 'POST') { attempts++; return }
    await route.fallback()
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await page.getByRole('button', { name: 'Adicionar livro' }).click()
  await page.getByLabel('Título', { exact: true }).fill('Novo livro')
  await page.getByLabel('Total de páginas').fill('100')
  const sent = page.waitForRequest(request => request.url().endsWith('/api/books') && request.method() === 'POST')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await sent
  await page.clock.fastForward(30_001)
  await expect(page.getByRole('alert')).toContainText('Não foi possível confirmar a operação')
  await expect(page.getByLabel('Título', { exact: true })).toHaveValue('Novo livro')
  await page.clock.fastForward(60_000)
  expect(attempts).toBe(1)
})

test('separa as ações e organiza a Biblioteca em uma grade responsiva', async ({ page }) => {
  const notStarted: Book = { ...reading, currentPage: 0, remainingPages: 1000, progressPercent: 0, status: 'QUERO_LER' }
  await api(page, { books: [
    notStarted, completed, { ...reading, id: 'third', title: 'Terceiro livro' },
    { ...completed, id: 'fourth', title: 'Quarto livro' },
  ] })
  await page.route('**/api/books/book-1/highlights', route => route.fulfill({ json: [] }))
  await page.goto('/')
  const readingList = page.getByRole('list', { name: 'Livros em leitura' })
  await expect(readingList.getByRole('button', { name: /^Destaques de/ })).toHaveCount(1)
  await expect(readingList.getByRole('button', { name: /^Atualizar página/ })).toHaveCount(1)
  await expect(readingList.getByRole('button', { name: /Editar livro|Excluir livro/ })).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Leituras' }).getByRole('button')).toHaveCount(3)
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  const libraryList = page.getByRole('list', { name: 'Livros da biblioteca' })
  await expect(libraryList.getByRole('button', { name: /^Editar livro/ })).toHaveCount(4)
  await expect(libraryList.getByRole('button', { name: /^Excluir livro/ })).toHaveCount(4)
  await expect(libraryList.getByRole('button', { name: /^Atualizar página/ })).toHaveCount(0)
  const [first, second, third] = await libraryList.getByRole('listitem').evaluateAll(items =>
    items.map(item => ({ x: item.getBoundingClientRect().x, y: item.getBoundingClientRect().y })))
  if (page.viewportSize()!.width > 600) {
    expect(second.y).toBe(first.y)
    expect(second.x).toBeGreaterThan(first.x)
    expect(third.x).toBe(first.x)
  } else {
    expect(second.x).toBe(first.x)
    expect(second.y).toBeGreaterThan(first.y)
  }
  await libraryList.getByRole('button', { name: reading.title, exact: true }).click()
  await page.getByRole('button', { name: 'Atualizar página', exact: true }).click()
  await page.getByLabel('Página atual').fill('1')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText('Página atualizada.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Em leitura', exact: true }).click()
  await expect(page.getByRole('heading', { name: reading.title })).toBeVisible()
})

test('mantém a ordem alfabética da Biblioteca ao adicionar, renomear e recarregar', async ({ page }) => {
  await api(page, { books: [completed, { ...reading, title: 'Zoologia' }] })
  await page.goto('/')
  const library = page.getByRole('button', { name: 'Biblioteca', exact: true })
  const titles = page.getByRole('list', { name: 'Livros da biblioteca' }).getByRole('heading')
  await library.click()
  await expect(titles).toHaveText(['Dom Casmurro', 'Zoologia'])

  await page.getByRole('button', { name: 'Adicionar livro' }).click()
  await page.getByLabel('Título').fill('Memórias')
  await page.getByLabel('Total de páginas').fill('100')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(titles).toHaveText(['Dom Casmurro', 'Memórias', 'Zoologia'])

  await page.getByRole('button', { name: 'Editar livro Zoologia' }).click()
  await page.getByLabel('Título').fill('Álgebra')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(titles).toHaveText(['Álgebra', 'Dom Casmurro', 'Memórias'])
  await page.reload()
  await library.click()
  await expect(titles).toHaveText(['Álgebra', 'Dom Casmurro', 'Memórias'])
})

test('desempata livros com o mesmo título pelo ID', async ({ page }) => {
  await api(page, { books: [
    { ...reading, id: 'b', title: 'Memórias', author: 'João' },
    { ...reading, id: 'a', title: 'Memórias', author: 'Maria' },
  ] })
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  const cards = page.getByRole('list', { name: 'Livros da biblioteca' }).getByRole('article')
  await expect(cards).toHaveText([/Maria/, /João/])
})

test('alinha cartões vizinhos quando só um título ocupa mais linhas', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 800 })
  await api(page, { books: [
    { ...reading, title: 'Os Irmãos Karamazov', author: 'Fiódor Dostoiévski' },
    { ...completed, title: 'O Conde de Monte Cristo e o retorno de Edmond Dantès', author: 'Alexandre Dumas' },
  ] })
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  const cards = page.getByRole('list', { name: 'Livros da biblioteca' }).getByRole('article')
  await expect(cards).toHaveCount(2)
  await page.evaluate(() => document.fonts.ready)
  const [first, second] = await cards.evaluateAll(elements => elements.map(card => ({
    width: card.getBoundingClientRect().width,
    height: card.getBoundingClientRect().height,
    lines: ['.identity p', '.page', 'progress', '.book-actions'].map(selector =>
      card.querySelector(selector)!.getBoundingClientRect().top),
    titleTextHeight: card.querySelector('h2 button')!.getBoundingClientRect().height,
  })))
  expect(second.titleTextHeight).not.toBe(first.titleTextHeight)
  expect(first.width).toBe(second.width)
  expect(first.height).toBe(second.height)
  expect(first.lines).toEqual(second.lines)
})

for (const remaining of [0, 1, 2]) {
  test('cartão e destaques exibem o mesmo progresso com ' + remaining + ' páginas restantes', async ({ page }) => {
    const book: Book = {
      ...reading, currentPage: 1000 - remaining, remainingPages: remaining,
      progressPercent: remaining ? 99 : 100, status: remaining ? 'LENDO' : 'CONCLUIDO',
    }
    await api(page, { books: [book] })
    await page.route('**/api/books/book-1/highlights', route => route.fulfill({ json: [] }))
    await page.goto('/')
    await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
    const progress = page.getByRole('progressbar', { name: 'Leitura de ' + book.title })
    const label = remaining === 1 ? '1 página restante' : remaining + ' páginas restantes'
    for (const screen of ['Biblioteca', 'Destaques']) {
      if (screen === 'Destaques') await page.getByRole('button', { name: book.title, exact: true }).click()
      await expect(progress).toHaveAttribute('value', String(book.currentPage))
      await expect(progress).toHaveAttribute('max', '1000')
      await expect(page.getByText(label, { exact: true })).toBeVisible()
      await expect(page.getByText(/Página .* de 1\.000/)).toBeVisible()
    }
  })
}

test('edita os três campos e exibe o progresso retornado pela API', async ({ page }) => {
  const writes = await api(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await page.getByRole('button', { name: 'Editar livro ' + reading.title }).click()
  await expect(page.getByLabel('Título')).toHaveValue(reading.title)
  await expect(page.getByLabel('Autor')).toHaveValue('Alexandre Dumas')
  await expect(page.getByLabel('Total de páginas')).toHaveValue('1000')
  await page.getByLabel('Título').fill('  Monte Cristo  ')
  await page.getByLabel('Autor').fill(' A. Dumas ')
  await page.getByLabel('Total de páginas').fill('900')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('status')).toHaveText('Livro atualizado.')
  expect(writes).toEqual([{
    method: 'PATCH', path: '/api/books/book-1', csrf: 'before-login',
    body: { title: 'Monte Cristo', author: 'A. Dumas', totalPages: 900,
      expected: { title: reading.title, author: reading.author, totalPages: reading.totalPages } },
  }])
  await expect(page.getByRole('heading', { name: 'Monte Cristo' })).toBeVisible()
  await expect(page.getByText('A. Dumas')).toBeVisible()
  await expect(page.getByText('Página 342 de 900')).toBeVisible()
  await expect(page.getByText('38%')).toBeVisible()
  await expect(page.getByText('558 páginas restantes')).toBeVisible()
})

async function openTwoTabs(page: Page, open: (tab: Page) => Promise<void>) {
  const other = await page.context().newPage()
  for (const tab of [page, other]) {
    await tab.goto('/')
    await open(tab)
  }
  return other
}

async function openBookEditor(tab: Page) {
  await tab.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await tab.getByRole('button', { name: 'Editar livro ' + reading.title }).click()
}

test('edita campos diferentes em duas abas sem sobrescrever a outra alteração', async ({ page, context }) => {
  const writes = await api(context)
  const other = await openTwoTabs(page, openBookEditor)
  await page.getByLabel('Autor').fill('Novo autor')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText('Novo autor', { exact: true })).toBeVisible()
  await other.getByLabel('Título').fill('Novo título')
  await other.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(other.getByText('Novo autor', { exact: true })).toBeVisible()
  expect(writes.map(write => write.body)).toEqual([
    { author: 'Novo autor', expected: { author: reading.author } },
    { title: 'Novo título', expected: { title: reading.title } },
  ])
  await other.getByRole('button', { name: 'Editar livro Novo título' }).click()
  await other.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(other.getByRole('dialog')).toHaveCount(0)
  expect(writes).toHaveLength(2)
})

test('mantém o rascunho e exige nova confirmação a cada conflito de título', async ({ page, context }) => {
  const writes = await api(context)
  const other = await openTwoTabs(page, openBookEditor)
  await page.getByLabel('Título').fill('Primeira edição')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Primeira edição' })).toBeVisible()

  const draft = other.getByLabel('Título')
  await draft.fill('Meu rascunho')
  await other.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(other.getByRole('alert')).toContainText('Título salvo: Primeira edição')
  await expect(draft).toHaveValue('Meu rascunho')
  expect(writes).toHaveLength(2)

  await page.getByRole('button', { name: 'Editar livro Primeira edição' }).click()
  await page.getByLabel('Título').fill('Segunda edição')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Segunda edição' })).toBeVisible()

  const confirm = other.getByRole('button', { name: 'Salvar minha edição' })
  await confirm.click()
  await expect(other.getByRole('alert')).toContainText('Título salvo: Segunda edição')
  await expect(draft).toHaveValue('Meu rascunho')
  await confirm.click()
  await expect(other.getByRole('heading', { name: 'Meu rascunho' })).toBeVisible()
  expect(writes[3].body).toEqual({ title: 'Meu rascunho', expected: { title: 'Primeira edição' } })
  expect(writes[4].body).toEqual({ title: 'Meu rascunho', expected: { title: 'Segunda edição' } })
})

test('cancelar o conflito de progresso mantém a página salva pela outra aba', async ({ page, context }) => {
  const writes = await api(context)
  const other = await openTwoTabs(page, tab =>
    tab.getByRole('button', { name: 'Atualizar página de ' + reading.title }).click())
  await page.getByLabel('Página atual').fill('500')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText('Página 500 de 1.000')).toBeVisible()
  await other.getByLabel('Página atual').fill('450')
  await other.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(other.getByRole('alert')).toContainText('Página atual salva: 500 de 1000')
  await expect(other.getByLabel('Página atual')).toHaveValue('450')
  await other.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(other.getByText('Página 500 de 1.000')).toBeVisible()
  expect(writes).toHaveLength(2)
})

test('remove autor, conclui pelo total e retoma a leitura pela Biblioteca', async ({ page }) => {
  const writes = await api(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  const edit = page.getByRole('button', { name: 'Editar livro ' + reading.title })
  await edit.click()
  await page.getByLabel('Autor').fill(' ')
  await page.getByLabel('Total de páginas').fill('342')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('status')).toHaveText('Livro atualizado.')
  expect(writes[0].body).toEqual({
    author: null, totalPages: 342, expected: { author: reading.author, totalPages: reading.totalPages },
  })
  await page.getByRole('button', { name: 'Em leitura', exact: true }).click()
  await expect(edit).toHaveCount(0)
  await expect(page.getByRole('heading', { name: reading.title })).toHaveCount(0)
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await edit.click()
  await expect(page.getByLabel('Autor')).toHaveValue('')
  await page.getByLabel('Total de páginas').fill('684')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Em leitura' }).click()
  await expect(page.getByText('50%')).toBeVisible()
})

test('bloqueia título vazio e totais inválidos e descarta a edição com Escape', async ({ page }) => {
  const writes = await api(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  const edit = page.getByRole('button', { name: 'Editar livro ' + reading.title })
  await edit.click()
  const save = page.getByRole('button', { name: 'Salvar' })
  await page.getByLabel('Título').fill('   ')
  await save.click()
  await expect(page.getByLabel('Título')).toBeFocused()
  await page.getByLabel('Título').fill('Rascunho')
  for (const total of ['', '341', '500.5', '2147483648']) {
    await page.getByLabel('Total de páginas').fill(total)
    await save.click()
    await expect(page.getByLabel('Total de páginas')).toBeFocused()
  }
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await edit.click()
  await expect(page.getByLabel('Título')).toHaveValue(reading.title)
  expect(writes).toHaveLength(0)
})

test('conflito com destaque mantém o livro anterior e permite corrigir o total', async ({ page }) => {
  await api(page, { highlightPage: 800 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await page.getByRole('button', { name: 'Editar livro ' + reading.title }).click()
  await page.getByLabel('Título').fill('Nova edição')
  await page.getByLabel('Total de páginas').fill('799')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('alert')).toHaveText('Há um destaque acima do novo total de páginas.')
  await expect(page.getByRole('heading', { name: reading.title })).toBeVisible()
  await expect(page.getByLabel('Título')).toHaveValue('Nova edição')
  await expect(page.getByLabel('Total de páginas')).toHaveValue('799')
  await page.getByLabel('Total de páginas').fill('800')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('heading', { name: 'Nova edição' })).toBeVisible()
})

test('confirma exclusão com aviso sobre destaques e permite cancelar por teclado ou botão', async ({ page }) => {
  const writes = await api(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  const open = page.getByRole('button', { name: 'Excluir livro ' + reading.title })
  const dialog = page.getByRole('dialog', { name: 'Excluir livro?' })
  await open.click()
  await expect(dialog).toContainText(reading.title)
  await expect(dialog).toContainText('todos os seus destaques')
  await expect(dialog.getByText('Cancelar')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await open.click()
  await dialog.getByText('Cancelar').click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('listitem')).toHaveCount(2)
  expect(writes).toHaveLength(0)
})

test('exclui apenas o livro confirmado e atualiza as duas listagens', async ({ page }) => {
  const writes = await api(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await page.getByRole('button', { name: 'Excluir livro ' + reading.title }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir livro' }).click()
  await expect(page.getByRole('status')).toContainText('Livro excluído')
  expect(writes).toEqual([{ method: 'DELETE', path: '/api/books/book-1', body: null, csrf: 'before-login' }])
  await page.getByRole('button', { name: 'Em leitura', exact: true }).click()
  await expect(page.getByText('0 livros em andamento')).toBeVisible()
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('listitem')).toContainText(completed.title)
  await page.getByRole('button', { name: 'Excluir livro ' + completed.title }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir livro' }).click()
  await expect(page.getByText('Adicione seu primeiro livro para começar.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Adicione seu primeiro livro para começar.')).toBeVisible()
})

test('falha de exclusão preserva o livro e permite tentar novamente', async ({ page }) => {
  await api(page)
  await page.route('**/api/books/book-1', route => route.fulfill({
    status: 404, json: { detail: 'Livro não encontrado.' },
  }), { times: 1 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await page.getByRole('button', { name: 'Excluir livro ' + reading.title }).click()
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Excluir livro' })
  await confirm.click()
  await expect(page.getByRole('alert')).toHaveText('Livro não encontrado.')
  await expect(page.getByRole('heading', { name: reading.title })).toBeVisible()
  await confirm.click()
  await expect(page.getByRole('status')).toContainText('Livro excluído')
})

test('sessão expirada ao excluir limpa a biblioteca antes do próximo login', async ({ page }) => {
  await api(page, { books: [reading], booksAfterLogin: [completed] })
  await page.route('**/api/books/book-1', route => route.fulfill({ status: 401 }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await page.getByRole('button', { name: 'Excluir livro ' + reading.title }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir livro' }).click()
  await expect(page.getByText('Sua sessão expirou. Entre novamente.')).toBeVisible()
  await expect(page.getByText(reading.title)).toHaveCount(0)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.getByRole('link', { name: 'Entrar com Google' }).click()
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('listitem')).toContainText(completed.title)
})

test('recusa listagem com IDs repetidos antes de oferecer exclusão', async ({ page }) => {
  await api(page, { books: [reading, { ...completed, id: reading.id }] })
  await page.goto('/')
  await expect(page.getByRole('alert')).toHaveText('Lista de livros inválida.')
  await expect(page.getByRole('article')).toHaveCount(0)
})

test('inicia uma nova leitura pela Biblioteca e preserva os livros em andamento', async ({ page }) => {
  const writes = await api(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await page.getByRole('button', { name: 'Adicionar livro' }).click()
  await page.getByLabel('Título').fill('Crime e Castigo')
  await page.getByLabel('Autor').fill('Fyodor Dostoyevsky')
  await page.getByLabel('Total de páginas').fill('600')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText('Página 0 de 600')).toBeVisible()
  await page.getByRole('button', { name: 'Em leitura', exact: true }).click()
  const list = page.getByRole('list', { name: 'Livros em leitura' })
  await expect(list.getByRole('heading')).toHaveText([reading.title])
  const start = page.getByRole('button', { name: 'Nova leitura' })
  await start.click()
  const dialog = page.getByRole('dialog', { name: 'Nova leitura' })
  await expect(dialog.getByRole('button', { name: /Crime e Castigo/ })).toContainText('Fyodor Dostoyevsky')
  await expect(dialog.getByText(reading.title)).toHaveCount(0)
  await expect(dialog.getByText(completed.title)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(start).toBeFocused()
  expect(writes).toHaveLength(1)
  await start.press('Enter')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: /Crime e Castigo/ }).press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(list.getByRole('heading')).toHaveText(['Crime e Castigo', reading.title])
  await expect(list.getByText('Página 1 de 600')).toBeVisible()
  expect(writes[1]).toMatchObject({
    method: 'POST', path: '/api/books/created-book/start', body: null,
  })
  await page.reload()
  await expect(list.getByText('Página 1 de 600')).toBeVisible()
  await start.click()
  await dialog.getByRole('button', { name: 'Abrir biblioteca' }).click()
  await expect(page.getByRole('heading', { name: 'Biblioteca' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Crime e Castigo' })).toHaveCount(1)
})

test('nova leitura preserva o progresso iniciado em outra aba', async ({ page, context }) => {
  const book: Book = { ...reading, currentPage: 0, remainingPages: 1000, progressPercent: 0, status: 'QUERO_LER' }
  const writes = await api(context, { books: [book] })
  const other = await openTwoTabs(page, tab => tab.getByRole('button', { name: 'Nova leitura' }).click())
  await page.getByRole('button', { name: /O Conde de Monte Cristo/ }).click()
  await expect(page.getByText('Página 1 de 1.000')).toBeVisible()
  await page.getByRole('button', { name: /Atualizar página de/ }).click()
  await page.getByLabel('Página atual').fill('50')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText('Página 50 de 1.000')).toBeVisible()
  await other.getByRole('button', { name: /O Conde de Monte Cristo/ }).click()
  await expect(other.getByRole('alert')).toContainText('O livro foi alterado.')
  await other.getByRole('button', { name: 'Cancelar' }).click()
  await expect(other.getByText('Página 50 de 1.000')).toBeVisible()
  expect(writes).toHaveLength(3)
})

test('nova leitura não conclui automaticamente um livro de uma página', async ({ page }) => {
  const writes = await api(page, { books: [{
    ...reading, title: 'Poema', totalPages: 1, currentPage: 0, remainingPages: 1, progressPercent: 0, status: 'QUERO_LER',
  }] })
  await page.goto('/')
  await page.getByRole('button', { name: 'Nova leitura' }).click()
  await expect(page.getByRole('button', { name: /Poema/ })).toBeDisabled()
  expect(writes).toHaveLength(0)
})

test('restaura a sessão, filtra LENDO e mantém concluídos na Biblioteca', async ({ page }) => {
  await api(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: reading.title })).toBeVisible()
  await expect(page.getByRole('heading', { name: completed.title })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: reading.title })).toBeVisible()
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await expect(page.getByRole('heading', { name: completed.title })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('falha no Google permite tentar novamente sem repetir o login automaticamente', async ({ page }) => {
  const writes = await api(page, { authenticated: false })
  await page.route('**/api/oauth2/authorization/google', route =>
    route.fulfill({ status: 302, headers: { location: '/?login=error' } }), { times: 1 })
  await page.goto('/')
  const enter = page.getByRole('button', { name: 'Entrar', exact: true })
  const login = page.getByRole('link', { name: 'Entrar com Google' })
  await enter.click()
  await login.click()
  await expect(page.getByRole('alert')).toContainText('Gmail verificada')
  await expect(page).toHaveURL('/')
  await enter.click()
  await login.click()
  await expect(page.getByRole('heading', { name: 'Em leitura' })).toBeVisible()
  expect(writes).toHaveLength(0)
})

test('primeiro acesso com Google abre a biblioteca e o logout usa o CSRF da sessão nova', async ({ page }) => {
  const writes = await api(page, { authenticated: false, books: [] })
  await page.goto('/')
  await page.getByRole('button', { name: 'Começar', exact: true }).click()
  const signup = page.getByRole('button', { name: 'Criar conta com Google' })
  await expect(signup).toBeDisabled()
  await page.getByText('Termos de uso', { exact: true }).click()
  await expect(page.getByText('Termos de teste')).toBeVisible()
  await page.getByText('Aviso de coleta e política de privacidade').click()
  await expect(page.getByText('Aviso de teste')).toBeVisible()
  await page.getByRole('checkbox').check()
  await expect(signup).toBeEnabled()
  await page.getByRole('checkbox').uncheck()
  await expect(signup).toBeDisabled()
  await page.getByRole('checkbox').check()
  await signup.click()
  await expect(page.getByText('Adicione seu primeiro livro para começar.')).toBeVisible()
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  expect(writes[0]).toMatchObject({
    method: 'POST', path: '/api/oauth2/authorization/google', csrf: 'before-login',
    body: { accepted: 'true', termsVersion: '2' },
  })
  expect(writes[1]).toMatchObject({ path: '/api/auth/logout', csrf: 'after-login' })
})

test('primeiro acesso pelo botão Entrar orienta a aceitar os termos', async ({ page }) => {
  const writes = await api(page, { authenticated: false })
  await page.route('**/api/oauth2/authorization/google', route =>
    route.fulfill({ status: 302, headers: { location: '/?login=consent' } }), { times: 1 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.getByRole('link', { name: 'Entrar com Google' }).click()
  await expect(page.getByRole('alert')).toContainText('aceite os termos')
  await page.getByRole('button', { name: 'Começar', exact: true }).click()
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByRole('button', { name: 'Criar conta com Google' })).toBeDisabled()
  expect(writes).toHaveLength(0)
})

test('bloqueia o aceite de termos incompletos e permite carregar o documento novamente', async ({ page }) => {
  const writes = await api(page, { authenticated: false })
  await page.route('**/api/auth/terms', route => route.fulfill({
    json: { version: '2', terms: 'Termos de teste' },
  }), { times: 1 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Começar', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Não foi possível ler os termos de uso.')
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByRole('button', { name: 'Criar conta com Google' })).toBeDisabled()
  expect(writes).toHaveLength(0)
})

test('permite tentar o cadastro novamente se a sessão não puder ser validada', async ({ page }) => {
  const writes = await api(page, { authenticated: false })
  await page.route('**/api/auth/csrf', route => route.fulfill({ status: 503 }), { times: 1 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Começar', exact: true }).click()
  await page.getByRole('checkbox').check()
  const signup = page.getByRole('button', { name: 'Criar conta com Google' })
  await signup.click()
  await expect(page.getByRole('alert')).toContainText('Serviço indisponível')
  expect(writes).toHaveLength(0)
  await signup.click()
  await expect(page.getByRole('heading', { name: 'Em leitura' })).toBeVisible()
})

test('exibe o limite de tentativas no login', async ({ page }) => {
  await api(page, { authenticated: false })
  await page.goto('/?login=limited')
  await expect(page.getByRole('alert')).toContainText('Muitas tentativas')
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
})

test('rejeita respostas incompletas ao adicionar, editar, atualizar e iniciar livros', async ({ page }) => {
  const pending: Book = { ...reading, id: 'pending', title: 'Pendente', currentPage: 0,
    remainingPages: 1000, progressPercent: 0, status: 'QUERO_LER' }
  await api(page, { books: [reading, pending] })
  await page.route('**/api/books**', route => route.request().method() === 'GET'
    ? route.fallback() : route.fulfill({ json: { id: 'incompleto' } }))
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const expectInvalid = async () => {
    await expect(page.getByRole('alert')).toHaveText('A API retornou um livro inválido.')
    await expect(page.getByRole('dialog')).toBeVisible()
    await button('Cancelar').click()
  }
  await button('Nova leitura').click()
  await page.getByRole('button', { name: /Pendente/ }).click()
  await expectInvalid()
  await button('Atualizar página de ' + reading.title).click()
  await page.getByLabel('Página atual').fill('400')
  await button('Salvar').click()
  await expectInvalid()
  await openBookEditor(page)
  await page.getByLabel('Título').fill('Novo título')
  await button('Salvar').click()
  await expectInvalid()
  await button('Adicionar livro').click()
  await page.getByLabel('Título').fill('Novo livro')
  await page.getByLabel('Total de páginas').fill('100')
  await button('Salvar').click()
  await expectInvalid()
  await expect(page.getByText('Página 342 de 1.000')).toBeVisible()
  await expect(page.getByText('Página 0 de 1.000')).toBeVisible()
})

test('biblioteca vazia permite adicionar livro sem autor', async ({ page }) => {
  const writes = await api(page, { books: [] })
  await page.goto('/')
  await page.getByRole('button', { name: 'Abrir biblioteca' }).click()
  await page.getByRole('button', { name: 'Adicionar livro' }).click()
  await page.getByLabel('Título').fill('  Livro novo  ')
  await page.getByLabel('Total de páginas').fill('250')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Livro novo' })).toBeVisible()
  expect(writes[0]).toMatchObject({ method: 'POST', body: { title: 'Livro novo', author: null, totalPages: 250 } })
})

test('concluir livro remove da lista atual e preserva na Biblioteca', async ({ page }) => {
  const writes = await api(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Atualizar página de ' + reading.title }).click()
  await page.getByLabel('Página atual').fill('1000')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText(reading.title + ' está na Biblioteca.')
  await expect(page.getByRole('heading', { name: reading.title })).toHaveCount(0)
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await expect(page.getByRole('progressbar', { name: 'Leitura de ' + reading.title })).toHaveAttribute('value', '1000')
  expect(writes[0]).toMatchObject({ method: 'PATCH', body: { currentPage: 1000, expected: { currentPage: 342 } } })
})

test('cancelar a edição preserva a página e não envia escrita', async ({ page }) => {
  const writes = await api(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Atualizar página de ' + reading.title }).click()
  await page.getByLabel('Página atual').fill('500')
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Página 342 de 1.000')).toBeVisible()
  expect(writes).toHaveLength(0)
})

for (const invalid of ['-1', '1001', '1.5', '']) {
  test('validação nativa bloqueia página inválida ' + JSON.stringify(invalid), async ({ page }) => {
    const writes = await api(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Atualizar página de ' + reading.title }).click()
    const input = page.getByLabel('Página atual')
    await input.fill(invalid)
    await page.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(input).toBeFocused()
    expect(await input.evaluate((node: HTMLInputElement) => node.checkValidity())).toBe(false)
    expect(writes).toHaveLength(0)
  })
}

test('erro ao salvar mantém os valores e permite uma nova tentativa', async ({ page }) => {
  const writes = await api(page)
  await page.route('**/api/books/book-1/progress', route =>
    route.fulfill({ status: 400, json: { detail: 'Página inválida.' } }), { times: 1 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Atualizar página de ' + reading.title }).click()
  await page.getByLabel('Página atual').fill('500')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Página inválida.')
  await expect(page.getByLabel('Página atual')).toHaveValue('500')
  await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeEnabled()
  await expect(page.getByText('Página 342 de 1.000')).toBeVisible()
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Página 500 de 1.000')).toBeVisible()
  expect(writes).toHaveLength(1)
})

test('sessão expirada ao salvar volta ao login com aviso', async ({ page }) => {
  await api(page, { patchStatus: 401 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Atualizar página de ' + reading.title }).click()
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Sua sessão expirou. Entre novamente.')
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: reading.title })).toHaveCount(0)
})

test('falha no logout informa o erro na biblioteca, no livro e nos mapas', async ({ page }) => {
  await api(page)
  await page.route('**/api/books/book-1/highlights', route => route.fulfill({ json: [] }))
  await page.route('**/api/highlight-maps', route => route.fulfill({ json: [] }))
  await page.route('**/api/auth/logout', route => route.fulfill({ status: 500 }), { times: 3 })
  await page.goto('/')
  const logout = page.getByRole('button', { name: 'Sair', exact: true })
  for (const screen of ['Biblioteca', reading.title, 'Mapas']) {
    await page.getByRole('button', { name: screen, exact: true }).click()
    await logout.click()
    await expect(page.getByRole('alert')).toContainText('Não foi possível sair.')
    await expect(logout).toBeEnabled()
  }
  await logout.click()
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
})

for (const failure of ['network', 'server', 'bad-gateway', 'gateway-timeout', 'internal', 'malformed', 'contract'] as const) {
  test('consulta falha por ' + failure + ' e se recupera ao tentar novamente', async ({ page }) => {
    await page.clock.install()
    await api(page)
    // Este interceptor vale só para a primeira consulta.
    await page.route('**/api/books', async route => {
      if (failure === 'network') return route.abort('failed')
      if (failure === 'server') return route.fulfill({ status: 503 })
      if (failure === 'bad-gateway') return route.fulfill({ status: 502 })
      if (failure === 'gateway-timeout') return route.fulfill({ status: 504 })
      if (failure === 'internal') return route.fulfill({ status: 500 })
      if (failure === 'malformed') return route.fulfill({ contentType: 'application/json', body: '{' })
      return route.fulfill({ json: [{ id: 'incomplete' }] })
    }, { times: 1 })
    await page.goto('/')
    if (['network', 'server', 'bad-gateway', 'gateway-timeout'].includes(failure)) {
      await expect(page.getByRole('status')).toHaveText('Iniciando servidor…')
      await page.clock.fastForward(5_001)
    } else {
      await expect(page.getByRole('alert')).toBeVisible()
      await page.clock.fastForward(60_000)
      await expect(page.getByRole('alert')).toBeVisible()
      await page.getByRole('button', { name: 'Tentar novamente' }).click()
    }
    await expect(page.getByRole('heading', { name: reading.title })).toBeVisible()
  })
}

test('bloqueia envios duplicados enquanto a atualização está pendente', async ({ page }) => {
  const writes = await api(page, { patchDelay: true })
  await page.goto('/')
  await page.getByRole('button', { name: 'Atualizar página de ' + reading.title }).click()
  await page.getByLabel('Página atual').fill('500')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Salvando…', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Cancelar', exact: true })).toBeDisabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(writes).toHaveLength(1)
})

test('texto do livro é exibido como texto e o favicon carrega', async ({ page }) => {
  const title = '<img src=x onerror=alert(1)>'
  await api(page, { books: [{ ...reading, title }] })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await expect(page.locator('article img')).toHaveCount(0)
  await expect(page.locator('.brand img')).toHaveJSProperty('naturalWidth', 256)
  const favicon = await page.locator('link[rel="icon"]').getAttribute('href')
  expect((await page.request.get(favicon!)).ok()).toBe(true)
})
