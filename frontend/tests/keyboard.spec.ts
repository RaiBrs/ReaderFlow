import { expect, test } from '@playwright/test'

test('entra com Google pelo teclado sem campos de senha ou cadastro manual', async ({ page }) => {
  let loggedIn = false
  await page.route('**/api/**', route => {
    if (route.request().url().endsWith('/oauth2/authorization/google')) {
      loggedIn = true
      return route.fulfill({ status: 302, headers: { location: '/' } })
    }
    return route.fulfill(loggedIn ? { json: [] } : { status: 401 })
  })
  await page.goto('/')
  const enter = page.getByRole('button', { name: 'Entrar', exact: true })
  await expect(enter).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(enter).toBeFocused()
  await page.keyboard.press('Enter')
  const login = page.getByRole('link', { name: 'Entrar com Google' })
  await expect(login).toHaveAttribute('href', '/api/oauth2/authorization/google')
  await expect(page.locator('input')).toHaveCount(0)
  await expect(page.getByText('Criar conta')).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Leituras' })).toHaveCount(0)
  await expect(login).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(enter).toBeFocused()
  await page.keyboard.press('Enter')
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
  await expect(library).toBeFocused()
  await expect(reading).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Enter')
  await expect(library).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'Biblioteca' })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(reading).toBeFocused()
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
    if (route.request().method() === 'POST') return route.fulfill({ status: 403 })
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click()
  await page.getByRole('button', { name: 'Adicionar livro' }).click()
  await page.getByLabel('Título').fill('Livro')
  await page.getByLabel('Total de páginas').fill('100')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('A sessão mudou. Recarregue a página.')
  await expect(page.getByLabel('Título')).toHaveValue('Livro')
})
