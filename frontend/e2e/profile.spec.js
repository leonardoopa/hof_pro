import { expect, test } from '@playwright/test'
import { collectPageErrors, signIn } from './helpers.js'

const dialog = (page) => page.getByRole('dialog', { name: 'Meu perfil' })

test('o nome e o CRO salvos em Meu perfil aparecem no menu e continuam depois de recarregar', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  await page.goto('/hoje')
  await page.getByRole('button', { name: 'Meu perfil' }).click()
  await expect(dialog(page).getByLabel('E-mail de acesso')).toHaveValue(api.email)
  await expect(dialog(page).getByLabel('E-mail de acesso')).not.toBeEditable()

  await dialog(page).getByLabel('Nome completo').fill('Marina Duarte Lopes')
  await dialog(page).getByLabel('Título').fill('Cirurgiã-Dentista')
  await dialog(page).getByLabel('Registro no CRO').fill('CRO-SP 12345')
  await dialog(page).getByRole('button', { name: 'Salvar' }).click()

  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByText('Perfil salvo')).toBeVisible()
  await expect(page.locator('.rail')).toContainText('Marina Duarte Lopes')
  await expect(page.locator('.rail')).toContainText('Cirurgiã-Dentista')
  await page.reload()
  await expect(page.locator('.rail')).toContainText('Marina Duarte Lopes')
  expect((await api.get('/auth/me')).license_number).toBe('CRO-SP 12345')
  expect(errors).toEqual([])
})

test('nome curto mostra o erro em português e mantém a janela aberta', async ({ page }) => {
  await signIn(page)
  await page.goto('/hoje')
  await page.getByRole('button', { name: 'Meu perfil' }).click()
  await dialog(page).getByLabel('Nome completo').fill('A')
  await dialog(page).getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog(page).getByRole('alert')).toHaveText('Nome completo: use pelo menos 2 caracteres.')
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('Meu perfil abre pela folha "Mais"', async ({ page }) => {
    await signIn(page)
    await page.goto('/hoje')
    await page.getByRole('button', { name: 'Mais' }).click()
    await page.getByRole('button', { name: 'Meu perfil' }).click()
    await dialog(page).getByLabel('Nome completo').fill('Marina Duarte Lopes')
    await dialog(page).getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog(page)).toHaveCount(0)
    await expect(page.getByRole('dialog', { name: 'Mais' })).toContainText('Marina Duarte Lopes')
  })
})
