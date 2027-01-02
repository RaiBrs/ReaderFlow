import { expect, test } from '@playwright/test'
import type { Book, Highlight, HighlightLink } from '../src/api'

test('duas abas preservam campos independentes e pedem confirmação para o mesmo texto', async ({ page, context }) => {
  const book: Book = {
    id: 'book', title: 'Memórias', author: null, totalPages: 100,
    currentPage: 10, remainingPages: 90, progressPercent: 10, status: 'LENDO',
  }
  let note: Highlight = { id: 'note', page: 10, content: 'Original' }
  const endpoint = '/api/books/book/highlights'
  const patches: unknown[] = []
  await context.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/books') return route.fulfill({ json: [book] })
    if (path === '/api/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'reader' } })
    if (path === endpoint) return route.fulfill({ json: [note] })
    if (path !== endpoint + '/note' || request.method() !== 'PATCH') throw new Error('Requisição inesperada')
    const { expected, ...changes } = request.postDataJSON()
    patches.push(request.postDataJSON())
    if (Object.entries(expected).some(([key, value]) => note[key as keyof Highlight] !== value)) {
      return route.fulfill({ status: 409, json: { detail: 'O destaque foi alterado.', current: note } })
    }
    note = { ...note, ...changes }
    return route.fulfill({ json: note })
  })

  const other = await context.newPage()
  const edit = (tab: typeof page) => tab.getByRole('button', { name: /Editar destaque/ }).click()
  const save = (tab: typeof page) => tab.getByRole('button', { name: 'Salvar destaque' }).click()
  for (const tab of [page, other]) {
    await tab.goto('/')
    await tab.getByRole('button', { name: 'Destaques de Memórias' }).click()
    await edit(tab)
  }
  await page.getByLabel('Anotação ou citação').fill('Novo texto')
  await save(page)
  await expect(page.getByText('Novo texto')).toBeVisible()
  await other.getByLabel('Página (1 a 100)').fill('11')
  await save(other)
  await expect(other.getByText('Novo texto')).toBeVisible()
  expect(patches).toEqual([
    { content: 'Novo texto', expected: { content: 'Original' } },
    { page: 11, expected: { page: 10 } },
  ])

  await edit(page)
  await edit(other)
  await page.getByLabel('Anotação ou citação').fill('Texto salvo')
  await save(page)
  await expect(page.getByText('Texto salvo')).toBeVisible()
  await other.getByLabel('Anotação ou citação').fill('Rascunho')
  await save(other)
  await expect(other.getByRole('alert')).toContainText('O destaque foi alterado.')
  await expect(other.getByRole('dialog')).toContainText('Texto salvo')
  await expect(other.getByLabel('Anotação ou citação')).toHaveValue('Rascunho')
  await other.getByRole('button', { name: 'Salvar minha edição' }).click()
  await expect(other.getByText('Rascunho')).toBeVisible()
  expect(patches[4]).toEqual({ content: 'Rascunho', expected: { content: 'Texto salvo' } })
  await edit(other)
  await other.getByLabel('Página (1 a 100)').fill('')
  await save(other)
  await expect(other.getByText('Sem página')).toBeVisible()
  expect(patches[5]).toEqual({ page: null, expected: { page: 11 } })
})

test('salva, edita e reencontra texto e página nos detalhes do livro', async ({ page }) => {
  const book: Book = {
    id: 'physical', title: 'O Conde de Monte Cristo', author: 'Alexandre Dumas', totalPages: 200,
    currentPage: 60, progressPercent: 30, remainingPages: 140, status: 'LENDO',
  }
  const notes: Highlight[] = [
    { id: 'text-only', page: null, content: 'Nota sem página' },
    { id: 'later', page: 142, content: 'A chegada' },
    { id: 'a-existing', page: 42, content: 'Primeira passagem' },
  ]
  const endpoint = '/api/books/physical/highlights'
  let reads = 0
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()
    if (path === '/api/books') return route.fulfill({ json: [book] })
    if (path === '/api/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'reader' } })
    if (path === endpoint && method === 'GET') {
      reads++
      return route.fulfill({ json: notes })
    }
    expect(request.headers()['x-csrf-token']).toBe('reader')
    if (path === endpoint && method === 'POST') {
      expect(request.postDataJSON()).toEqual({ page: 42, content: 'Uma ideia sobre solidão' })
      const note = { id: 'b-saved', page: 42, content: 'Uma ideia sobre solidão' }
      notes.unshift(note)
      return route.fulfill({ status: 201, json: note })
    }
    if (path === endpoint + '/b-saved' && method === 'PATCH') {
      expect(request.postDataJSON()).toEqual({
        content: 'Solidão e memória', expected: { content: 'Uma ideia sobre solidão' },
      })
      const updated = { id: 'b-saved', page: 42, content: 'Solidão e memória' }
      notes[0] = updated
      return route.fulfill({ json: updated })
    }
    throw new Error('Requisição inesperada ' + method + ' ' + path)
  })

  await page.goto('/')
  const openBook = page.getByRole('button', { name: 'Destaques de ' + book.title })
  await openBook.click()
  await expect(page.getByRole('button', { name: 'Voltar' })).toBeFocused()
  const list = page.getByRole('list', { name: 'Destaques do livro' })
  const rows = list.getByRole('listitem')
  await expect(rows).toHaveText([/Primeira passagem/, /A chegada/, /Nota sem página/])
  await expect(list.getByRole('button', { name: 'Excluir destaque: Nota sem página', exact: true })).toBeVisible()
  const search = page.getByRole('searchbox', { name: 'Buscar neste livro' })
  await page.getByRole('button', { name: 'Novo destaque' }).click()
  await page.getByLabel('Página (1 a 200)').fill('42')
  await expect(page.getByLabel('Anotação ou citação')).toHaveAttribute('maxlength', '10000')
  await page.getByLabel('Anotação ou citação').fill('Uma ideia sobre solidão')
  await page.getByRole('button', { name: 'Salvar destaque' }).click()
  await expect(rows).toHaveText([/Primeira passagem/, /Uma ideia sobre solidão/, /A chegada/, /Nota sem página/])
  await search.fill('pagina 42')
  await expect(rows).toHaveText([/Primeira passagem/, /Uma ideia sobre solidão/])
  await expect(list.getByRole('button', { name: 'Editar destaque da página 42: Primeira passagem' })).toBeVisible()
  const edit = list.getByRole('button', { name: 'Editar destaque da página 42: Uma ideia sobre solidão' })
  await edit.press('Enter')
  await expect(page.getByLabel('Página (1 a 200)')).toHaveValue('42')
  await expect(page.getByLabel('Anotação ou citação')).toHaveValue('Uma ideia sobre solidão')
  await expect(page.getByLabel('Anotação ou citação')).toHaveAttribute('maxlength', '10000')
  await page.getByLabel('Anotação ou citação').fill('Solidão e memória')
  await page.getByRole('button', { name: 'Salvar destaque' }).click()
  await expect(rows).toHaveText([/Primeira passagem/, /Solidão e memória/])
  await search.fill('MEMORIA')
  await expect(rows).toHaveText([/Solidão e memória/])
  await expect(page.getByRole('heading', { name: book.title, exact: true })).toBeVisible()
  expect(reads).toBe(1)

  await search.fill('sem correspondência')
  await expect(page.getByText('Nenhum destaque encontrado.')).toBeVisible()
  await page.getByRole('button', { name: 'Limpar busca' }).click()
  await expect(rows).toHaveText([/Primeira passagem/, /Solidão e memória/, /A chegada/, /Nota sem página/])
  await page.getByRole('button', { name: 'Voltar', exact: false }).click()
  await expect(page.getByRole('heading', { name: 'Em leitura' })).toBeFocused()
  await openBook.click()
  await expect(rows).toHaveText([/Primeira passagem/, /Solidão e memória/, /A chegada/, /Nota sem página/])
  expect(reads).toBe(2)
})

test('encontra o mesmo destaque com e sem acentos no livro e no mapa', async ({ page }) => {
  let fullReads = 0
  const book: Book = {
    id: 'book', title: 'Memórias', author: null, totalPages: 100,
    currentPage: 40, progressPercent: 40, remainingPages: 60, status: 'LENDO',
  }
  const notes: Highlight[] = [
    { id: 'first', page: 12, content: 'Ação e escolha' },
    { id: 'second', page: 30, content: 'Outra ideia' },
  ]
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/books') return route.fulfill({ json: [book] })
    if (path === '/api/books/book/highlights') return route.fulfill({ json: notes })
    if (path === '/api/highlight-maps') {
      return route.fulfill({ json: [{ id: 'map', name: 'Ideias', bookId: book.id }] })
    }
    if (path === '/api/highlight-maps/map/overview') {
      return route.fulfill({ json: {
        entries: [{ ...notes[0], bookId: book.id, bookTitle: book.title }], links: [], hasMore: true,
      } })
    }
    if (path === '/api/highlights') {
      fullReads++
      return route.fulfill({ json: notes.map(note => ({ ...note, bookId: book.id, bookTitle: book.title })) })
    }
    throw new Error('Requisição inesperada: ' + path)
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Destaques de Memórias' }).click()
  const rows = page.getByRole('list', { name: 'Destaques do livro' }).getByRole('listitem')
  const queries = ['ação', 'acao', 'AÇÃO']
  for (const query of queries) {
    await page.getByRole('searchbox', { name: 'Buscar neste livro' }).fill(query)
    await expect(rows).toHaveText([/Ação e escolha/])
  }

  await page.getByRole('button', { name: 'Mapas', exact: true }).click()
  await page.getByRole('button', { name: 'Ideias Memórias' }).click()
  await expect(page.getByRole('region', { name: 'Destaque selecionado' })).toContainText('Ação e escolha')
  expect(fullReads).toBe(0)
  await page.getByRole('button', { name: 'Lista', exact: true }).click()
  const search = page.getByRole('searchbox', { name: 'Buscar destaques' })
  const results = page.getByRole('listitem')
  for (const query of queries) {
    await search.fill(query)
    await expect(results).toHaveText([/Ação e escolha/])
  }
  await search.fill('memorias')
  await expect(results).toHaveCount(2)
  await search.fill('pag. 30')
  await expect(results).toHaveText([/Outra ideia/])
  await page.getByRole('button', { name: 'Mapa', exact: true }).click()
  await expect(search).toHaveCount(0)
  await page.getByRole('button', { name: 'Lista', exact: true }).click()
  await expect(search).toHaveValue('pag. 30')
  await expect(results).toHaveText([/Outra ideia/])
  await search.fill('   ')
  await expect(results).toHaveCount(2)
  expect(fullReads).toBe(1)
})

test('permite escolher um destaque de outro livro quando o principal está vazio', async ({ page }) => {
  const book = { id: 'main', title: 'Principal', author: null, totalPages: 100,
    currentPage: 0, progressPercent: 0, remainingPages: 100, status: 'QUERO_LER' }
  await page.route('**/api/books', route => route.fulfill({ json: [book, { ...book, id: 'other', title: 'Outro' }] }))
  await page.route('**/api/highlight-maps', route => route.fulfill({
    json: [{ id: 'map', name: 'Ideias', bookId: book.id }],
  }))
  await page.route('**/api/highlight-maps/map/overview', route => route.fulfill({
    json: { entries: [], links: [], hasMore: true },
  }))
  await page.route('**/api/highlights', route => route.fulfill({
    json: [{ id: 'note', bookId: 'other', bookTitle: 'Outro', page: 10, content: 'Reflexão' }],
  }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Mapas', exact: true }).click()
  await page.getByRole('button', { name: 'Ideias Principal' }).click()
  await page.getByRole('button', { name: 'Lista', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Buscar destaques' }).fill('reflexao')
  const choice = page.getByRole('button', { name: /^Reflexão/ })
  await expect(choice).toHaveAttribute('aria-pressed', 'false')
  await choice.click()
  await expect(choice).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('region', { name: 'Destaque selecionado' })).toContainText('Reflexão')
})

for (const full of [false, true]) {
  test('cancela a consulta de ' + (full ? 'lista' : 'mapa') + ' ao voltar à galeria', async ({ page }) => {
    await page.route('**/api/books', route => route.fulfill({ json: [] }))
    await page.route('**/api/highlight-maps', route => route.fulfill({ json: [{ id: 'map', name: 'Ideias', bookId: null }] }))
    const overview = '/api/highlight-maps/map/overview'
    const path = full ? '/api/highlights' : overview
    let release!: () => void
    const pending = new Promise<void>(resolve => { release = resolve })
    if (full) await page.route('**' + overview, route => route.fulfill({ json: { entries: [], links: [], hasMore: true } }))
    await page.route('**' + path, async route => {
      await pending
      await route.fulfill({ json: [] })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Mapas', exact: true }).click()
    const request = page.waitForRequest('**' + path)
    await page.getByRole('button', { name: 'Ideias Sem livro vinculado' }).click()
    if (full) await page.getByRole('button', { name: 'Lista', exact: true }).click()
    await request
    const canceled = page.waitForEvent('requestfailed', request => request.url().endsWith(path))
    try {
      await page.getByRole('button', { name: 'Voltar aos mapas' }).click()
      await canceled
      await expect(page.getByRole('alert')).toHaveCount(0)
    } finally {
      release()
    }
  })
}

test('registra uma página, conecta ideias entre livros e revisita o mapa', async ({ page }) => {
  const first: Book = {
    id: 'first', title: 'Monte Cristo', author: 'Alexandre Dumas', totalPages: 100,
    currentPage: 60, progressPercent: 60, remainingPages: 40, status: 'LENDO',
  }
  const second: Book = { ...first, id: 'second', title: 'Dom Casmurro', currentPage: 100,
    progressPercent: 100, remainingPages: 0, status: 'CONCLUIDO' }
  const notes = new Map<string, Highlight[]>([
    [first.id, []], [second.id, [{ id: 'second-note', page: null, content: 'Uma voz pouco confiável' }]],
  ])
  let links: HighlightLink[] = []
  let failDisconnect = true
  let releaseConnection!: () => void
  const pendingConnection = new Promise<void>(resolve => { releaseConnection = resolve })
  const maps: { id: string, name: string, bookId: string | null }[] = [
    { id: 'other-map', name: 'Conexões existentes', bookId: null },
  ]

  await page.route('**/api/**', async route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    const method = req.method()
    if (path === '/api/books') return route.fulfill({ json: [first, second] })
    if (path === '/api/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'reader' } })
    if (path === '/api/highlights') {
      return route.fulfill({ json: [first, second].flatMap(book =>
        notes.get(book.id)?.map(note => ({ ...note, bookId: book.id, bookTitle: book.title })) ?? []) })
    }
    if (path === '/api/highlight-maps' && method === 'GET') return route.fulfill({ json: maps })
    if (path.endsWith('/overview')) {
      const connected = path.includes('/prison/') && links.length > 0
      const entries = (connected ? [first, second] : [first]).flatMap(book =>
        notes.get(book.id)?.map(note => ({ ...note, bookId: book.id, bookTitle: book.title })) ?? [])
      return route.fulfill({ json: { entries, links: connected ? links : [], hasMore: !connected } })
    }
    if (path === '/api/books/first/highlights' && method === 'GET') return route.fulfill({ json: notes.get(first.id) })
    expect(req.headers()['x-csrf-token']).toBe('reader')
    if (path === '/api/highlight-maps/other-map' && method === 'PATCH') {
      expect(req.postDataJSON()).toEqual({
        name: 'Fernand e a traição', bookId: first.id, expected: { name: 'Conexões existentes', bookId: null },
      })
      maps[0].bookId = first.id
      maps[0].name = 'Fernand e a traição'
      return route.fulfill({ json: maps[0] })
    }
    if (path === '/api/highlight-maps' && method === 'POST') {
      expect(req.postDataJSON()).toEqual({ name: 'Dantès na prisão', bookId: first.id })
      const map = { id: 'prison', name: 'Dantès na prisão', bookId: first.id }
      maps.push(map)
      return route.fulfill({ status: 201, json: map })
    }
    if (path === '/api/books/first/highlights' && method === 'POST') {
      expect(req.postDataJSON()).toEqual({ page: 42, content: null })
      const note: Highlight = { id: 'first-note', page: 42, content: null }
      notes.set(first.id, [note])
      return route.fulfill({ status: 201, json: note })
    }
    if (path === '/api/highlight-maps/prison/links/first-note/second-note' && method === 'PUT') {
      await pendingConnection
      links = [{ firstId: 'first-note', secondId: 'second-note' }]
      return route.fulfill({ status: 204 })
    }
    if (path === '/api/highlight-maps/prison/links/second-note/first-note' && method === 'DELETE') {
      if (failDisconnect) {
        failDisconnect = false
        return route.fulfill({ status: 503 })
      }
      links = []
      return route.fulfill({ status: 204 })
    }
    throw new Error('Requisição inesperada ' + method + ' ' + path)
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Destaques de Monte Cristo' }).click()
  await expect(page.getByRole('heading', { name: 'Destaques', exact: true })).toBeVisible()
  const mapButton = page.getByRole('navigation', { name: 'Leituras' }).getByRole('button', { name: 'Mapas' })
  async function saveWhileNavigationIsBlocked(path: string, action: string) {
    let release!: () => void
    const pending = new Promise<void>(resolve => { release = resolve })
    await page.route('**/api/' + path, async route => {
      await pending
      await route.fallback()
    }, { times: 1 })
    try {
      await page.getByRole('button', { name: action, exact: true }).click()
      await expect(page.getByRole('button', { name: 'Biblioteca', exact: true })).toBeDisabled()
      await expect(page.getByRole('button', { name: 'Em leitura', exact: true })).toBeDisabled()
      await expect(mapButton).toBeDisabled()
      await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeDisabled()
    } finally {
      release()
    }
    await expect(mapButton).toBeEnabled()
  }
  await expect(page.getByRole('main').getByRole('button', { name: /mapa/i })).toHaveCount(0)
  const newButton = page.getByRole('button', { name: 'Novo destaque' })
  await expect(newButton).toBeVisible()
  await newButton.click()
  await page.getByRole('button', { name: 'Salvar destaque' }).click()
  await expect(page.getByRole('alert')).toContainText('Informe uma página')
  await page.getByLabel('Página (1 a 100)').fill('42')
  await page.getByRole('button', { name: 'Salvar destaque' }).click()
  await expect(page.getByText('Página marcada')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Excluir destaque da página 42', exact: true })).toBeVisible()
  await mapButton.click()
  await expect(page.getByRole('heading', { name: 'Mapas de conexões' })).toBeVisible()
  await page.getByRole('button', { name: 'Editar mapa Conexões existentes', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Conexões existentes Sem livro vinculado', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Nome do mapa')).toHaveValue('Conexões existentes')
  await page.getByLabel('Nome do mapa').fill(' Fernand e a traição ')
  await page.getByLabel('Livro principal').selectOption(first.id)
  await page.route('**/api/highlight-maps/other-map', route => route.fulfill({ status: 503 }), { times: 1 })
  await page.getByRole('button', { name: 'Salvar alterações', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Serviço indisponível')
  await expect(mapButton).toBeEnabled()
  await saveWhileNavigationIsBlocked('highlight-maps/other-map', 'Salvar alterações')
  await expect(page.getByRole('list', { name: 'Seus mapas' }).getByRole('button', { name: 'Fernand e a traição Monte Cristo', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Novo mapa' }).click()
  await page.getByLabel('Nome do mapa').fill('Dantès na prisão')
  await page.getByLabel('Livro principal').selectOption(first.id)
  await saveWhileNavigationIsBlocked('highlight-maps', 'Criar mapa')
  const selector = page.getByLabel('Conectar a outro destaque')
  await selector.focus()
  await selector.selectOption('second-note')
  await page.getByRole('button', { name: 'Conectar', exact: true }).click()
  const navigation = page.getByRole('navigation', { name: 'Leituras' })
  const back = page.getByRole('button', { name: 'Voltar aos mapas' })
  const openBook = page.getByRole('button', { name: 'Abrir livro' })
  try {
    await expect(page.getByRole('status')).toHaveText('Atualizando conexão…')
    await expect(back).toBeDisabled()
    await expect(openBook).toBeDisabled()
    await expect(navigation.getByRole('button', { name: 'Biblioteca' })).toBeDisabled()
    await expect(navigation.getByRole('button', { name: 'Em leitura' })).toBeDisabled()
    await expect(mapButton).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Sair' })).toBeDisabled()
  } finally {
    releaseConnection()
  }
  await expect(page.getByText('Destaques conectados.')).toBeVisible()
  await expect(back).toBeEnabled()
  await expect(openBook).toBeEnabled()
  await page.getByRole('button', { name: 'Em leitura', exact: true }).click()
  await page.getByRole('button', { name: 'Destaques de Monte Cristo' }).click()
  await mapButton.click()
  const gallery = page.getByRole('list', { name: 'Seus mapas' })
  await expect(gallery.getByRole('listitem')).toHaveCount(2)
  await gallery.getByRole('button', { name: 'Fernand e a traição Monte Cristo', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Fernand e a traição' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Desconectar' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Voltar aos mapas' }).click()
  await gallery.getByRole('button', { name: 'Dantès na prisão Monte Cristo', exact: true }).click()
  await expect(page.getByRole('button', {
    name: 'Desconectar destaque de Dom Casmurro: Uma voz pouco confiável', exact: true,
  })).toBeVisible()
  await page.getByRole('button', { name: /^Uma voz pouco confiável/ }).click()
  await expect(page.getByText('Uma voz pouco confiável', { exact: true })).toBeVisible()
  const disconnect = page.getByRole('button', { name: 'Desconectar destaque de Monte Cristo da página 42', exact: true })
  await disconnect.click()
  await expect(page.getByRole('alert')).toContainText('Serviço indisponível')
  await expect(back).toBeEnabled()
  await expect(mapButton).toBeEnabled()
  await expect(disconnect).toBeEnabled()
  await disconnect.click()
  await expect(page.getByText('Conexão removida.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Desconectar' })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('renomear em outra aba preserva o livro principal alterado', async ({ page, context }) => {
  const book = { id: 'first', title: 'Primeiro', author: null, totalPages: 100,
    currentPage: 0, remainingPages: 100, progressPercent: 0, status: 'QUERO_LER' }
  let map = { id: 'map', name: 'Ideias', bookId: book.id }
  const writes: unknown[] = []
  await context.route('**/api/books', route => route.fulfill({ json: [book, { ...book, id: 'second', title: 'Segundo' }] }))
  await context.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'reader' } }))
  await context.route('**/api/highlight-maps', route => route.fulfill({ json: [map] }))
  await context.route('**/api/highlight-maps/map', route => {
    const { expected, ...changes } = route.request().postDataJSON()
    writes.push(route.request().postDataJSON())
    if (Object.entries(expected).some(([field, value]) => map[field as keyof typeof map] !== value)) {
      return route.fulfill({ status: 409, json: { current: map } })
    }
    map = { ...map, ...changes }
    return route.fulfill({ json: map })
  })
  const other = await context.newPage()
  for (const tab of [page, other]) {
    await tab.goto('/')
    await tab.getByRole('button', { name: 'Mapas', exact: true }).click()
    await tab.getByRole('button', { name: 'Editar mapa Ideias' }).click()
  }
  await other.getByLabel('Livro principal').selectOption('second')
  await other.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(other.getByRole('button', { name: 'Ideias Segundo' })).toBeVisible()
  await page.getByLabel('Nome do mapa').fill('Novo nome')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByRole('button', { name: 'Novo nome Segundo' })).toBeVisible()
  expect(writes).toEqual([
    { bookId: 'second', expected: { bookId: 'first' } },
    { name: 'Novo nome', expected: { name: 'Ideias' } },
  ])
  await page.reload()
  await page.getByRole('button', { name: 'Mapas', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Novo nome Segundo' })).toBeVisible()
})

test('abrir livro ausente na lista consulta a API e preserva o mapa em caso de erro', async ({ page }) => {
  const book = { id: 'new', title: 'Novo livro', author: null, totalPages: 100,
    currentPage: 0, remainingPages: 100, progressPercent: 0, status: 'QUERO_LER' }
  await page.route('**/api/books', route => route.fulfill({ json: [] }))
  await page.route('**/api/highlight-maps', route => route.fulfill({ json: [{ id: 'map', name: 'Ideias', bookId: 'new' }] }))
  await page.route('**/api/highlight-maps/map/overview', route => route.fulfill({
    json: { entries: [], links: [], hasMore: false },
  }))
  await page.route('**/api/books/new', route => route.fulfill({ json: book }))
  await page.route('**/api/books/new', route => route.fulfill({
    status: 404, json: { detail: 'Livro não encontrado.' },
  }), { times: 1 })
  await page.route('**/api/books/new/highlights', route => route.fulfill({ json: [] }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Mapas', exact: true }).click()
  await page.getByRole('button', { name: 'Ideias Sem livro vinculado', exact: true }).click()
  const open = page.getByRole('button', { name: 'Abrir livro' })
  await open.click()
  await expect(page.getByRole('alert')).toHaveText('Livro não encontrado.')
  await expect(page.getByRole('heading', { name: 'Ideias' })).toBeVisible()
  await open.click()
  await expect(page.getByRole('heading', { name: 'Novo livro' })).toBeVisible()
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Novo livro' })).toHaveCount(1)
})

test('ordena mapas em português com desempate por ID após salvar e recarregar', async ({ page }) => {
  const book = { id: 'book', title: 'Livro', author: null, totalPages: 10,
    currentPage: 0, remainingPages: 10, progressPercent: 0, status: 'QUERO_LER' }
  const maps = [
    { id: 'z', name: 'Zebra', bookId: book.id },
    { id: 'b', name: 'Árvore', bookId: 'other' },
    { id: 'a', name: 'Árvore', bookId: book.id },
  ]
  await page.route('**/api/books', route => route.fulfill({ json: [book, { ...book, id: 'other', title: 'Outro' }] }))
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'reader' } }))
  await page.route('**/api/highlight-maps', route => route.fulfill({ json: maps }))
  await page.route('**/api/highlight-maps/z', route => {
    maps[0].name = route.request().postDataJSON().name
    return route.fulfill({ json: maps[0] })
  })
  const cards = page.getByRole('list', { name: 'Seus mapas' }).getByRole('listitem')
  const openMaps = () => page.getByRole('button', { name: 'Mapas', exact: true }).click()
  await page.goto('/')
  await openMaps()
  await expect(cards).toHaveText([/Árvore\s*Livro/, /Árvore\s*Outro/, /Zebra/])
  await page.getByRole('button', { name: 'Editar mapa Zebra' }).click()
  await page.getByLabel('Nome do mapa').fill('Zoologia')
  await page.route('**/api/highlight-maps/z', route => {
    maps[0].name = 'Zoologia salva'
    return route.fulfill({ status: 409, json: { current: maps[0] } })
  }, { times: 1 })
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByRole('alert')).toContainText('Zoologia salva')
  await expect(page.getByLabel('Nome do mapa')).toHaveValue('Zoologia')
  await page.route('**/api/highlight-maps/z', route => {
    expect(route.request().postDataJSON()).toEqual({ name: 'Zoologia', expected: { name: 'Zoologia salva' } })
    return route.fallback()
  }, { times: 1 })
  await page.getByRole('button', { name: 'Confirmar alterações' }).click()
  await expect(cards).toHaveText([/Árvore\s*Livro/, /Árvore\s*Outro/, /Zoologia/])
  await page.reload()
  await openMaps()
  await expect(cards).toHaveText([/Árvore\s*Livro/, /Árvore\s*Outro/, /Zoologia/])
})

test('organiza quatro mapas em linhas sem rolagem horizontal', async ({ page }) => {
  const maps = ['Prisão', 'Memória', 'Fé', 'Tempo'].map((name, index) => ({
    id: String(index), name, bookId: null,
  }))
  await page.route('**/api/books', route => route.fulfill({ json: [] }))
  await page.route('**/api/highlight-maps', route => route.fulfill({ json: maps }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Mapas', exact: true }).click()
  const cards = page.getByRole('list', { name: 'Seus mapas' }).getByRole('listitem')
  await expect(cards).toHaveCount(4)
  const width = page.viewportSize()!.width
  const columns = width >= 1024 ? 3 : width >= 601 ? 2 : 1
  const positions = await cards.evaluateAll(items =>
    items.map(item => ({ x: item.getBoundingClientRect().x, y: item.getBoundingClientRect().y })))
  expect(positions[columns].x).toBe(positions[0].x)
  expect(positions[columns].y).toBeGreaterThan(positions[0].y)
  expect(positions.filter(card => card.y === positions[0].y)).toHaveLength(columns)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
})

test('abre Mapas pela navegação, vincula um livro e só exclui após confirmação', async ({ page }) => {
  const book = { id: 'a', title: 'Dom Casmurro', author: null, totalPages: 200,
    currentPage: 0, progressPercent: 0, remainingPages: 200, status: 'QUERO_LER' }
  let deletions = 0
  await page.route('**/api/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/books') return route.fulfill({ json: [book] })
    if (path === '/api/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'reader' } })
    if (path === '/api/highlight-maps' && request.method() === 'GET') return route.fulfill({ json: [] })
    if (path === '/api/highlight-maps' && request.method() === 'POST') {
      expect(request.postDataJSON()).toEqual({ name: 'Memória', bookId: book.id })
      return route.fulfill({ status: 201, json: { id: 'map', ...request.postDataJSON() } })
    }
    if (path === '/api/highlight-maps/map/overview') {
      return route.fulfill({ json: { entries: [], links: [], hasMore: false } })
    }
    if (path === '/api/highlight-maps/map' && request.method() === 'DELETE') {
      expect(request.headers()['x-csrf-token']).toBe('reader')
      deletions++
      if (deletions === 1) return route.fulfill({ status: 500 })
      if (deletions === 2) return route.fulfill({ status: 200, json: { deleted: false } })
      return route.fulfill({ status: 204 })
    }
    throw new Error('Requisição inesperada ' + path)
  })
  await page.goto('/')
  const maps = page.getByRole('button', { name: 'Mapas', exact: true })
  await maps.click()
  await expect(maps).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Voltar ao livro')).toHaveCount(0)
  await page.getByRole('button', { name: 'Novo mapa' }).click()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByRole('heading', { name: 'Mapas de conexões' })).toBeFocused()
  await page.getByRole('button', { name: 'Novo mapa' }).click()
  await page.getByLabel('Nome do mapa').fill('Memória')
  await page.getByRole('button', { name: 'Criar mapa' }).click()
  await expect(page.getByLabel('Livro principal')).toBeFocused()
  await page.getByLabel('Livro principal').selectOption(book.id)
  await page.getByRole('button', { name: 'Criar mapa' }).click()
  await page.getByRole('button', { name: 'Voltar aos mapas' }).click()
  await expect(page.getByRole('heading', { name: 'Mapas de conexões' })).toBeFocused()
  const card = page.getByRole('button', { name: 'Memória Dom Casmurro' })
  const remove = page.getByRole('button', { name: 'Excluir mapa Memória' })
  await expect(card).toBeVisible()
  await remove.click()
  await page.keyboard.press('Escape')
  await expect(card).toBeVisible()
  expect(deletions).toBe(0)
  await remove.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Excluir mapa' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Serviço indisponível')
  await dialog.getByRole('button', { name: 'Excluir mapa' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('A API não confirmou a exclusão.')
  await expect(card).toBeVisible()
  await dialog.getByRole('button', { name: 'Excluir mapa' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(card).toHaveCount(0)
  expect(deletions).toBe(3)
})
