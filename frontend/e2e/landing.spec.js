import { expect, test } from '@playwright/test'
import { PHONE, collectPageErrors } from './helpers.js'

const step = (page, name) => page.getByRole('region', { name })

test('quem chega sem conta vê a página pública e vai para o cadastro', async ({ page }) => {
  const errors = collectPageErrors(page)
  await page.goto('/')
  await expect(page).toHaveTitle('HOF PRO | Prontuário para harmonização facial')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('O prontuário da harmonização começa no rosto.')
  await expect(page.locator('#preco')).toContainText('R$ 39,90')
  await expect(page.locator('#preco')).toContainText('R$ 399,99')
  await page.getByRole('link', { name: 'Criar conta' }).first().click()
  await expect(page).toHaveURL(/\/cadastro$/)
  expect(errors).toEqual([])
})

test('o ponto marcado no rosto muda o estoque, o orçamento e o retorno', async ({ page }) => {
  await page.goto('/')
  await expect(step(page, 'O orçamento sai preenchido do plano.')).toContainText('R$ 1.650,00')
  await page.getByRole('button', { name: 'Skinbooster' }).click()

  // Pelo toque no desenho.
  const face = page.locator('.lp-portrait .line-face')
  await page.waitForTimeout(1000) // o enquadramento termina de assentar
  const box = await face.boundingBox()
  await page.mouse.click(box.x + box.width * 0.4946, box.y + box.height * 0.8377)
  await expect(step(page, 'Toque no rosto e o ponto está marcado.')).toContainText('Mento, pogônio')
  await expect(step(page, 'O lote certo baixa do estoque.')).toContainText('SK-3350')
  await expect(step(page, 'O orçamento sai preenchido do plano.')).toContainText('R$ 2.350,00')

  // Pelo teclado, o mesmo ponto sai.
  const point = page.getByRole('button', { name: 'Mento, pogônio, Skinbooster' })
  await point.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Mento, pogônio: ponto retirado')).toBeVisible()
  await expect(step(page, 'O lote certo baixa do estoque.')).not.toContainText('SK-3350')
})

test('sem nenhum ponto, cada etapa diz o que fazer', async ({ page }) => {
  await page.goto('/')
  const marked = page.getByRole('group', { name: 'Pontos do rosto' }).locator('[aria-pressed="true"]')
  await expect(marked).toHaveCount(4)
  for (const treatment of ['Botox', 'Preenchimento']) {
    await page.getByRole('button', { name: treatment, exact: true }).click()
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: new RegExp(`, ${treatment}$`) }).first().press('Enter')
  }
  await expect(page.getByText('Marque um ponto no rosto para ver esta etapa.')).toHaveCount(5)
})

test.describe('no celular', () => {
  test.use(PHONE)
  test('a ação e o rosto cabem na primeira tela, sem rolar de lado', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('link', { name: 'Criar conta' }).first()).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.lp-options')).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
})
