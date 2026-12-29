import { expect, test } from '@playwright/test'
import { collectPageErrors, invite, signIn } from './helpers.js'

test('quem recebeu o convite cria a conta e vai à fila do dia; o link não serve para outra', async ({ page }) => {
  const errors = collectPageErrors(page)
  const link = `/cadastro?convite=${invite()}`
  await page.goto(link)
  await page.getByLabel(/nome/i).first().fill('Profissional da Tela')
  await page.getByLabel(/e-?mail/i).fill(`tela-${Date.now()}@example.com`)
  await page.getByLabel(/senha/i).first().fill('senha-de-teste-123')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/hoje$/)
  expect(errors).toEqual([])

  await page.getByRole('button', { name: 'Sair' }).click()
  await expect(page).toHaveURL(/\/entrar$/)
  await page.goto(link)
  await expect(page.getByRole('heading', { name: 'Este convite não vale mais' })).toBeVisible()
  await expect(page.locator('form')).toHaveCount(0)
  await page.getByRole('link', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
})

test('sem convite não há cadastro: a tela diz como assinar e leva ao plano', async ({ page }) => {
  await page.goto('/cadastro')
  await expect(page.getByRole('heading', { name: 'Cadastro por convite' })).toBeVisible()
  await expect(page).toHaveTitle('Cadastro por convite | HOF PRO')
  await expect(page.locator('form')).toHaveCount(0)
  await page.getByRole('link', { name: 'Ver o plano' }).click()
  await expect(page.locator('#preco-titulo')).toBeInViewport({ ratio: 1 })
})

test('sessão preparada pela API entra direto', async ({ page }) => {
  await signIn(page)
  await page.goto('/')
  await expect(page).toHaveURL(/\/hoje$/)
})

test('no celular, o botão de entrar aparece sem rolar a tela', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('/entrar')
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeInViewport({ ratio: 1 })
  // O rosto é decoração: o leitor de tela vai direto ao formulário.
  await expect(page.locator('.auth .line-face')).toHaveAttribute('aria-hidden', 'true')
})

test('dá para conferir a senha digitada antes de entrar', async ({ page }) => {
  await page.goto('/entrar')
  const password = page.getByLabel('Senha', { exact: true })
  await password.fill('senha-de-teste-123')
  await page.getByRole('button', { name: 'Mostrar senha' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Ocultar senha' }).click()
  await expect(password).toHaveAttribute('type', 'password')
})

test('senha errada explica o que houve; quem ainda não assinou vai ao plano', async ({ page }) => {
  await page.goto('/entrar')
  await page.getByLabel(/e-?mail/i).fill('ninguem@example.com')
  await page.getByLabel('Senha', { exact: true }).fill('senha-errada-123')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.locator('.alert.error')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Criar conta' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Ver o plano' }).click()
  await expect(page.locator('#preco-titulo')).toBeInViewport({ ratio: 1 })
})

/** Conta pronta, sem deixar o navegador autenticado. */
async function account(page) {
  const user = { full_name: 'Profissional E2E', email: `volta-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, password: 'senha-de-teste-123', invite: invite() }
  expect((await page.request.post('/api/auth/register', { data: user })).ok()).toBeTruthy()
  return user
}
async function enter(page, user) {
  await page.getByLabel(/e-?mail/i).fill(user.email)
  await page.getByLabel('Senha', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

test('entrar abre a tela pedida; quem saiu volta para a tela inicial', async ({ page }) => {
  const user = await account(page)
  await page.goto('/financeiro?aba=precos')
  await expect(page).toHaveURL(/\/entrar$/)
  await enter(page, user)
  await expect(page).toHaveURL(/\/financeiro\?aba=precos$/)

  await page.getByRole('button', { name: 'Sair' }).click()
  await expect(page).toHaveURL(/\/entrar$/)
  await expect(page.getByText('Sua sessão terminou')).toHaveCount(0)
  await enter(page, user)
  await expect(page).toHaveURL(/\/hoje$/)
})

test('sessão vencida: a entrada diz o que houve e devolve à mesma tela', async ({ page }) => {
  const user = await account(page)
  await page.goto('/entrar')
  await enter(page, user)
  await expect(page).toHaveURL(/\/hoje$/)
  await page.evaluate(() => localStorage.setItem('hofpro.token', 'vencido'))
  await page.goto('/estoque')
  await expect(page.getByText('Sua sessão terminou. Entre de novo para voltar de onde parou.')).toBeVisible()
  await enter(page, user)
  await expect(page).toHaveURL(/\/estoque$/)
  await expect(page.getByRole('heading', { name: 'Estoque' })).toBeVisible()
})

test('sem conexão ao abrir, a pessoa continua com a conta e tenta de novo', async ({ page }) => {
  await signIn(page)
  await page.route('**/api/auth/me', (route) => route.abort())
  await page.goto('/agenda')
  await expect(page.getByText('Sem conexão com o servidor.')).toBeVisible()
  await expect(page).toHaveURL(/\/agenda$/)
  await page.unroute('**/api/auth/me')
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.getByRole('heading', { name: 'Agenda' })).toBeVisible()
})
