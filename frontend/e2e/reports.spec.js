// Relatórios: o mês em uma frase, no rosto e nos últimos seis meses, cada desenho com a tabela ao lado.
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { collectPageErrors, createPatient, createPlan, signIn, stopClock } from './helpers.js'

test.use({ timezoneId: 'America/Sao_Paulo' })

const nameOf = (date, style = { month: 'long' }) => date.toLocaleDateString('pt-BR', style)
const key = (date) => date.toLocaleDateString('sv-SE').slice(0, 7)
const row = (page, name) => page.getByRole('table', { name: 'Aplicações por região' }).getByRole('row').filter({ hasText: name })

/** Duas pacientes atendidas neste mês: quatro pontos, um deles com lote. */
async function busyMonth(api) {
  const clara = await createPatient(api, 'Clara Nunes')
  const first = await createPlan(api, clara, ['testa', 'botox'], ['testa', 'botox'], ['masseter', 'botox'])
  await api.post(`/plans/${first.id}/apply`)
  const product = await api.post('/inventory/products', { brand: 'Marca E2E', name: 'Ácido hialurônico', kind: 'preenchedor', unit: 'ml' })
  const lot = await api.post('/inventory/lots', { product_id: product.id, number: 'AH-7', expires_on: '2099-12-31', quantity: 10 })
  const vera = await createPatient(api, 'Vera Dias')
  const second = await api.post(`/patients/${vera.id}/plans`, { points: [{ region: 'masseter', treatment: 'preenchimento', x: 0.3, y: 0.6, amount: 1.5, lot_id: lot.id }] })
  await api.post(`/plans/${second.id}/apply`)
  return { clara, vera }
}

test('o mês em uma frase e no rosto, com a conta ao lado', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const at = await stopClock(page, api)
  const { clara } = await busyMonth(api)
  const month = nameOf(at('12:00'))

  await page.goto('/relatorios')
  await expect(page.getByText(`2 pacientes atendidos e 4 aplicações em ${month}, até hoje. 2 cadastros novos.`)).toBeVisible()

  // testa no meio; masseter dos dois lados, com um círculo por tratamento
  await expect(page.locator('.bubble')).toHaveCount(5)
  await expect(row(page, 'Testa')).toContainText('Botox')
  await expect(row(page, 'Masseter')).toContainText('1 de Botox')
  await expect(row(page, 'Masseter')).toContainText('1 de preenchimento')
  await expect(row(page, 'Masseter').getByRole('cell').last()).toHaveText('2')

  // a linha acende os círculos da região, e o círculo acende a linha
  await row(page, 'Masseter').hover()
  await expect(page.locator('.bubble.quiet')).toHaveCount(1)
  await page.locator('.bubble[data-region="testa"]').hover()
  await expect(page.locator('.bubble.quiet')).toHaveCount(4)
  await expect(page.locator('.bubble-tip')).toHaveText('2 de BotoxTesta')
  await expect(row(page, 'Testa')).toHaveClass(/is-lit/)

  // quem foi atendida, com o caminho para a ficha; só o ponto com lote entra em produtos, e a tela diz isso
  await expect(page.getByRole('link', { name: 'Clara Nunes' })).toHaveAttribute('href', `/pacientes/${clara.id}`)
  const products = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Produtos e lotes do mês' }) })
  await expect(products).toContainText('AH-7')
  await expect(products).toContainText('1,5 ml')
  await expect(products).toContainText('3 pontos aplicados sem lote não entram nesta conta.')

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar o mês' }).click()])
  expect(download.suggestedFilename()).toBe(`mensal-${key(at('12:00'))}.csv`)
  const csv = readFileSync(await download.path(), 'utf8')
  for (const text of ['Clara Nunes', 'Masseter', 'AH-7']) expect(csv).toContain(text)
  expect(errors).toEqual([])
})

test('os seis meses levam a outro mês, que fica no endereço', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  await busyMonth(api)
  const now = at('12:00')
  const before = new Date(now.getFullYear(), now.getMonth() - 1, 15)

  await page.goto('/relatorios')
  const table = page.getByRole('table', { name: 'Seis meses' })
  await expect(table.getByRole('columnheader')).toHaveCount(6)
  await expect(table.getByRole('row', { name: /^Pacientes/ }).getByRole('cell')).toHaveText(['0', '0', '0', '0', '0', '2'])
  await expect(page.getByRole('link', { name: 'Próximo mês' })).toHaveCount(0) // o mês que vem não tem relatório

  await table.getByRole('link', { name: nameOf(before, { month: 'long', year: 'numeric' }) }).click()
  await expect(page).toHaveURL(new RegExp(`mes=${key(before)}`))
  await expect(page.getByText(/^Nenhuma aplicação registrada em /)).toBeVisible()
  await expect(page.getByText('As regiões aparecem neste rosto')).toBeVisible()
  await expect(page.locator('.bubble')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: nameOf(before, { month: 'long', year: 'numeric' }) })).toBeVisible()

  await page.getByRole('link', { name: 'Próximo mês' }).click()
  await expect(page.locator('.bubble')).toHaveCount(5)
  await page.goto('/relatorios?mes=2999-99')
  await expect(page.locator('.bubble')).toHaveCount(5)
})

test('no celular cabe na largura, com o rosto antes da lista', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await signIn(page)
  await stopClock(page, api)
  await busyMonth(api)
  await page.goto('/relatorios')
  await expect(page.locator('.bubble')).toHaveCount(5)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  const face = await page.locator('.month-map .line-face').boundingBox()
  const table = await page.getByRole('table', { name: 'Aplicações por região' }).boundingBox()
  expect(face.y + face.height).toBeLessThanOrEqual(table.y + 1)
  // o nome da coluna acompanha cada valor
  await expect(page.locator('.table.stack td[data-label="Usado"]').first()).toBeVisible()
})
