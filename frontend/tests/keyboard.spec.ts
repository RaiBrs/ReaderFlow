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
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('E-mail')).toBeFocused()
  await page.keyboard.type('reader@example.com')
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Senha')).toBeFocused()
  await page.keyboard.type('test-password')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Em leitura' })).toBeVisible()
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
