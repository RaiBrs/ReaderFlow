import { expect, test } from '@playwright/test'
import type { Book, Highlight, HighlightLink } from '../src/api'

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
  const maps = [{ id: 'other-map', name: 'Conexões existentes' }]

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
    if (path === '/api/highlight-maps/other-map/links') return route.fulfill({ json: [] })
    if (path === '/api/highlight-maps/prison/links' && method === 'GET') return route.fulfill({ json: links })
    if (path === '/api/books/first/highlights' && method === 'GET') return route.fulfill({ json: notes.get(first.id) })
    expect(req.headers()['x-csrf-token']).toBe('reader')
    if (path === '/api/highlight-maps/other-map' && method === 'PATCH') {
      expect(req.postDataJSON()).toEqual({ name: 'Fernand e a traição' })
      maps[0].name = 'Fernand e a traição'
      return route.fulfill({ json: maps[0] })
    }
    if (path === '/api/highlight-maps' && method === 'POST') {
      expect(req.postDataJSON()).toEqual({ name: 'Dantès na prisão' })
      const map = { id: 'prison', name: 'Dantès na prisão' }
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
      links = [{ firstId: 'first-note', secondId: 'second-note' }]
      return route.fulfill({ status: 204 })
    }
    if (path === '/api/highlight-maps/prison/links/second-note/first-note' && method === 'DELETE') {
      links = []
      return route.fulfill({ status: 204 })
    }
    throw new Error('Requisição inesperada ' + method + ' ' + path)
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Destaques de Monte Cristo' }).click()
  await expect(page.getByRole('heading', { name: 'Destaques', exact: true })).toBeVisible()
  const mapButton = page.getByRole('button', { name: 'Mapa de conexões', exact: true })
  const newButton = page.getByRole('button', { name: 'Novo destaque' })
  await expect(newButton).toBeVisible()
  const [mapSize, newSize] = await Promise.all([mapButton.boundingBox(), newButton.boundingBox()])
  expect(mapSize?.width).toBeCloseTo(newSize!.width, 0)
  expect(mapSize?.height).toBe(newSize?.height)
  await page.getByRole('button', { name: 'Novo destaque' }).click()
  await page.getByRole('button', { name: 'Salvar destaque' }).click()
  await expect(page.getByRole('alert')).toContainText('Informe uma página')
  await page.getByLabel('Página (1 a 100)').fill('42')
  await page.getByRole('button', { name: 'Salvar destaque' }).click()
  await expect(page.getByText('Página marcada')).toBeVisible()
  await page.getByRole('button', { name: 'Mapa de conexões', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Mapas de conexões' })).toBeVisible()
  await page.getByRole('button', { name: 'Renomear mapa Conexões existentes', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Conexões existentes', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Nome do mapa')).toHaveValue('Conexões existentes')
  await page.getByLabel('Nome do mapa').fill(' Fernand e a traição ')
  await page.getByRole('button', { name: 'Salvar nome', exact: true }).click()
  await expect(page.getByRole('list', { name: 'Seus mapas' }).getByRole('button', { name: 'Fernand e a traição', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Novo mapa' }).click()
  await page.getByLabel('Nome do mapa').fill('Dantès na prisão')
  await page.getByRole('button', { name: 'Criar mapa' }).click()
  await page.getByLabel('Conectar a outro destaque').selectOption('second-note')
  await page.getByRole('button', { name: 'Conectar', exact: true }).click()
  await expect(page.getByText('Destaques conectados.')).toBeVisible()
  await page.getByRole('button', { name: 'Em leitura', exact: true }).click()
  await page.getByRole('button', { name: 'Destaques de Monte Cristo' }).click()
  await page.getByRole('button', { name: 'Mapa de conexões', exact: true }).click()
  const gallery = page.getByRole('list', { name: 'Seus mapas' })
  await expect(gallery.getByRole('listitem')).toHaveCount(2)
  const row = await gallery.getByRole('listitem').evaluateAll(items =>
    items.map(item => ({ x: item.getBoundingClientRect().x, y: item.getBoundingClientRect().y })))
  expect(row[1].x).toBeGreaterThan(row[0].x)
  expect(row[1].y).toBe(row[0].y)
  await gallery.getByRole('button', { name: 'Fernand e a traição', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Fernand e a traição' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Desconectar' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Voltar aos mapas' }).click()
  await gallery.getByRole('button', { name: 'Dantès na prisão', exact: true }).click()
  await page.getByRole('button', { name: /Uma voz pouco confiável/ }).click()
  await expect(page.getByText('Uma voz pouco confiável', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Desconectar' }).click()
  await expect(page.getByText('Conexão removida.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Desconectar' })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
