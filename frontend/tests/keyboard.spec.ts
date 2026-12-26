import { expect, test } from '@playwright/test'

test('login pode ser enviado pelo teclado com nomes acessíveis', async ({ page }) => {
  let loggedIn = false
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'test' } })
    if (path.endsWith('/login')) {
      loggedIn = true
      return route.fulfill({ status: 204 })
    }
    return route.fulfill(loggedIn ? { json: [] } : { status: 401 })
  })
  await page.goto('/')
  await expect(page.getByLabel('E-mail')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Leituras' })).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('E-mail')).toBeFocused()
  await page.keyboard.type('reader@example.com')
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Senha')).toBeFocused()
  await page.keyboard.type('test-password')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Em leitura' })).toBeVisible()
})

test('navega pelo painel com o teclado na mesma ordem dos atalhos visíveis', async ({ page }) => {
  await page.route('**/api/books', route => route.fulfill({ json: [] }))
  await page.goto('/')
  const navigation = page.getByRole('navigation', { name: 'Leituras' })
  const reading = navigation.getByRole('button', { name: 'Em leitura' })
  const library = navigation.getByRole('button', { name: 'Biblioteca' })
  await expect(reading).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(reading).toBeFocused()
  await expect(reading).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Tab')
  await expect(library).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(library).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'Biblioteca' })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(navigation.getByRole('button', { name: 'Mapas' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Adicionar livro' })).toBeFocused()
  const menu = (await navigation.boundingBox())!
  const content = (await page.getByRole('main').boundingBox())!
  if (page.viewportSize()!.width > 900) {
    expect(menu.x + menu.width).toBeLessThan(content.x)
  } else {
    expect(menu.y + menu.height).toBeLessThan(content.y)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})

test('resposta 403 em uma escrita pede atualização e preserva o formulário', async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'test' } })
    if (path.endsWith('/login')) return route.fulfill({ status: 403 })
    return route.fulfill({ status: 401 })
  })
  await page.goto('/')
  await page.getByLabel('E-mail').fill('reader@example.com')
  await page.getByLabel('Senha').fill('test-password')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('A sessão mudou. Recarregue a página.')
  await expect(page.getByLabel('E-mail')).toHaveValue('reader@example.com')
})
