import { expect, test } from '@playwright/test'
import { collectPageErrors, signIn } from './helpers.js'

test('cadastro pela tela leva à lista de pacientes', async ({ page }) => {
  const errors = collectPageErrors(page)
  await page.goto('/cadastro')
  await page.getByLabel(/nome/i).first().fill('Profissional da Tela')
  await page.getByLabel(/e-?mail/i).fill(`tela-${Date.now()}@example.com`)
  await page.getByLabel(/senha/i).first().fill('senha-de-teste-123')
  await page.getByRole('button', { name: /criar conta|cadastrar/i }).click()
  await expect(page).toHaveURL(/\/pacientes$/)
  expect(errors).toEqual([])
})

test('sessão preparada pela API entra direto', async ({ page }) => {
  await signIn(page)
  await page.goto('/')
  await expect(page).toHaveURL(/\/pacientes$/)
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

test('senha errada explica o que houve e o aviso some ao trocar para o cadastro', async ({ page }) => {
  await page.goto('/entrar')
  await page.getByLabel(/e-?mail/i).fill('ninguem@example.com')
  await page.getByLabel('Senha', { exact: true }).fill('senha-errada-123')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.locator('.alert.error')).toBeVisible()
  await page.getByRole('link', { name: 'Criar conta' }).click()
  await expect(page.getByRole('heading', { name: 'Criar conta' })).toBeVisible()
  await expect(page.locator('.alert.error')).toHaveCount(0)
})
