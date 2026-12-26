import { expect, test } from '@playwright/test'
import { collectPageErrors, createPatient, signIn } from './helpers.js'

const mainNav = (page) => page.getByRole('navigation', { name: 'Principal' })
const noSideScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

test('menu do computador: grupos com nome e número do que pede ação', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const product = await api.post('/inventory/products', { brand: 'Marca', name: 'Toxina', kind: 'toxina', unit: 'U' })
  await api.post('/inventory/lots', { product_id: product.id, number: 'VENCIDO', expires_on: '2020-01-01', quantity: 10 })
  await page.goto('/pacientes')

  await expect(mainNav(page).getByRole('link', { name: 'Estoque 1 lote vencido ou vencendo' })).toBeVisible()
  await expect(mainNav(page).getByRole('link', { name: 'Retornos', exact: true })).toBeVisible()
  await mainNav(page).getByRole('link', { name: 'Agenda' }).click()
  await expect(page).toHaveURL(/\/agenda$/)
  await expect(page).toHaveTitle('Agenda | HOF PRO')
  expect(errors).toEqual([])
})

test('a aba do navegador não mostra o nome do paciente', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Maria Sigilosa')
  await page.goto(`/pacientes/${patient.id}/anamnese`)
  await expect(page.getByRole('heading', { name: 'Maria Sigilosa' })).toBeVisible()
  await expect(page).toHaveTitle('Ficha do paciente | HOF PRO')
})

test('teclado: o primeiro Tab leva ao conteúdo', async ({ page }) => {
  await signIn(page)
  await page.goto('/agenda')
  await expect(page.getByRole('heading', { name: 'Agenda' })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Ir para o conteúdo' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('barra de baixo mostra o nome de cada tela, e "Mais" abre o resto', async ({ page }) => {
    await signIn(page)
    await page.goto('/pacientes')
    for (const name of ['Hoje', 'Agenda', 'Pacientes', 'Retornos']) {
      const link = mainNav(page).getByRole('link', { name })
      await expect(link.getByText(name)).toBeVisible()
      expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44)
    }
    await noSideScroll(page)

    const more = mainNav(page).getByRole('button', { name: 'Mais' })
    await more.click()
    const sheet = page.getByRole('dialog', { name: 'Mais' })
    await expect(sheet.getByRole('link', { name: 'Financeiro' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(more).toBeFocused()

    await more.click()
    await sheet.getByRole('link', { name: 'Financeiro' }).click()
    await expect(page).toHaveURL(/\/financeiro$/)
    await expect(sheet).toHaveCount(0)
  })

  test('tocar duas vezes em "Mais" abre e fecha: nada da folha fica embaixo do dedo', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await signIn(page)
    await page.goto('/pacientes')
    const { x, y, width, height } = await mainNav(page).getByRole('button', { name: 'Mais' }).boundingBox()
    const sheet = page.getByRole('dialog', { name: 'Mais' })
    await page.touchscreen.tap(x + width / 2, y + height / 2)
    await expect(sheet.getByRole('button', { name: 'Fechar' })).toBeInViewport({ ratio: 1 })
    await page.waitForTimeout(400) // a folha sobe
    await page.touchscreen.tap(x + width / 2, y + height / 2)
    await expect(sheet).toHaveCount(0)
    await expect(page).toHaveURL(/\/pacientes$/)
    await expect(page.getByRole('heading', { name: 'Pacientes' })).toBeVisible()
  })

  test('na folha "Mais", perfil, tema e sair têm nome escrito', async ({ page }) => {
    await signIn(page)
    await page.goto('/pacientes')
    await mainNav(page).getByRole('button', { name: 'Mais' }).click()
    const sheet = page.getByRole('dialog', { name: 'Mais' })
    for (const name of ['Meu perfil', 'Usar tema escuro', 'Sair']) {
      await expect(sheet.getByText(name, { exact: true })).toBeVisible()
      expect((await sheet.getByRole('button', { name }).boundingBox()).height).toBeGreaterThanOrEqual(44)
    }
    await sheet.getByRole('button', { name: 'Usar tema escuro' }).click()
    await expect(sheet.getByRole('button', { name: 'Usar tema claro' })).toBeVisible()
    await sheet.getByRole('button', { name: 'Sair' }).click()
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
  })
})
