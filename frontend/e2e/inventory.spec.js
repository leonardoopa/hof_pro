// Estoque: a frase do alto, o que pede ação primeiro, e cada produto com os lotes em linhas.
import { expect, test } from '@playwright/test'
import { PHONE, collectPageErrors, createPatient, expectAtThumb, signIn } from './helpers.js'

// O servidor conta os dias no fuso da clínica.
const isoIn = (days) => new Date(Date.now() + days * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
const dateIn = (days) => isoIn(days).split('-').reverse().join('/')

const attention = (page) => page.getByRole('region', { name: 'Precisam de atenção' })
const section = (page, name) => page.getByRole('region', { name, exact: true })
const lotRow = (page, number) => page.locator('tr').filter({ hasText: number })
const button = (scope, name) => scope.getByRole('button', { name })
const toast = (page, text) => page.locator('.toast').filter({ hasText: text })

/** Produto com os lotes [número, dias até vencer, entrada, saldo]. Saldo diferente da entrada vem de um ajuste. */
async function stock(api, product, ...lots) {
  const { id } = await api.post('/inventory/products', { kind: 'preenchedor', unit: 'ml', ...product })
  const created = []
  for (const [number, days, quantity, balance = quantity] of lots) {
    const lot = await api.post('/inventory/lots', { product_id: id, number, expires_on: isoIn(days), quantity })
    if (balance !== quantity) await api.patch(`/inventory/lots/${lot.id}`, { balance, reason: 'Contagem' })
    created.push(lot)
  }
  return { id, lots: created }
}

test('o estoque em uma frase, o que pede ação primeiro e o saldo que dá para usar em cada produto', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  await stock(api, { brand: 'Marca A', name: 'Toxina botulínica', kind: 'toxina', unit: 'U', anvisa_registration: '1234567' }, ['TX-1', 40, 100, 62], ['TX-2', 260, 100])
  await stock(api, { brand: 'Marca B', name: 'Volume' }, ['AH-1', 17, 10, 3])
  await stock(api, { brand: 'Marca C', name: 'Skinbooster', kind: 'skinbooster' }, ['SK-5', -13, 5, 2])
  await page.goto('/estoque')

  await expect(page.getByText('3 produtos e 4 lotes com saldo. 1 lote venceu com saldo e 1 vence em 17 dias.')).toBeVisible()

  const items = attention(page).getByRole('listitem')
  await expect(items).toHaveCount(2)
  await expect(items.first()).toContainText('Marca C Skinbooster')
  await expect(items.first()).toContainText(`Lote SK-5 venceu há 13 dias, ${dateIn(-13)}`)
  await expect(items.first()).toContainText('sobram 2 ml')
  await expect(items.last()).toContainText('Marca B Volume')
  await expect(items.last()).toContainText(`Lote AH-1 vence em 17 dias, ${dateIn(17)}`)
  await expect(items.last()).toContainText('sobram 3 ml')

  const toxin = section(page, 'Marca A Toxina botulínica')
  expect((await attention(page).boundingBox()).y).toBeLessThan((await toxin.boundingBox()).y)
  await expect(toxin.getByText('162 U')).toBeVisible()
  await expect(toxin).toContainText('Toxina')
  await expect(toxin).toContainText('Anvisa 1234567')
  await expect(lotRow(page, 'TX-1')).toContainText(`vence em 40 dias, ${dateIn(40)}`)
  await expect(lotRow(page, 'TX-1').getByText('62 de 100 U', { exact: true })).toBeVisible()
  await expect(lotRow(page, 'TX-1')).toContainText('Válido')
  await expect(lotRow(page, 'AH-1')).toContainText('Vence logo')

  // o vencido aparece com o que sobra, mas não entra no saldo do produto
  await expect(lotRow(page, 'SK-5')).toContainText('Vencido')
  await expect(lotRow(page, 'SK-5').getByText('2 de 5 ml', { exact: true })).toBeVisible()
  await expect(section(page, 'Marca C Skinbooster').getByText('0 ml')).toBeVisible()
  expect(errors).toEqual([])
})

test('lote vencido: o ajuste sai do aviso, e o lote sem saldo fica recolhido', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const { lots } = await stock(api, { brand: 'Marca C', name: 'Skinbooster' }, ['SK-5', -13, 5, 2], ['SK-6', 200, 5])
  await page.goto('/estoque')

  await button(attention(page), 'Ajustar saldo do lote SK-5').click()
  const dialog = page.getByRole('dialog', { name: 'Ajustar saldo do lote SK-5' })
  await expect(dialog).toContainText('Marca C Skinbooster')
  await dialog.getByLabel('Novo saldo (ml)').fill('0')
  await dialog.getByLabel('Motivo do ajuste').fill('Descarte por validade')
  await button(dialog, 'Salvar').click()
  await expect(dialog).toHaveCount(0)
  await expect(toast(page, 'Saldo salvo')).toBeVisible()

  await expect(attention(page)).toHaveCount(0)
  await expect(page.getByText('1 produto e 1 lote com saldo. Nenhum lote vence nos próximos 30 dias.')).toBeVisible()
  const [last] = await api.get(`/inventory/lots/${lots[0].id}/movements`)
  expect(last).toMatchObject({ kind: 'ajuste', delta: -2, balance_after: 0, reason: 'Descarte por validade' })

  await expect(lotRow(page, 'SK-6')).toBeVisible()
  await expect(lotRow(page, 'SK-5')).toHaveCount(0)
  await button(page, 'Mostrar 1 lote sem saldo').click()
  await expect(lotRow(page, 'SK-5')).toContainText('Sem saldo')
  await expect(lotRow(page, 'SK-5').getByText('0 de 5 ml', { exact: true })).toBeVisible()
  await button(page, 'Esconder 1 lote sem saldo').click()
  await expect(lotRow(page, 'SK-5')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('ações do lote: pacientes à vista, histórico e ajuste no menu, e o foco volta ao botão', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const { lots: [lot] } = await stock(api, { brand: 'Marca A', name: 'Toxina', kind: 'toxina', unit: 'U' }, ['TX-1', 200, 100])
  const treat = async (name, phone, ...regions) => {
    const patient = await api.post('/patients', { full_name: name, phone })
    const plan = await api.post(`/patients/${patient.id}/plans`, {
      points: regions.map(([region, point_key = ''], i) => ({ region, point_key, treatment: 'botox', x: 0.4 + i * 0.05, y: 0.3, amount: 2, lot_id: lot.id })),
    })
    await api.post(`/plans/${plan.id}/apply`)
    return patient
  }
  await treat('Clara Nunes', '(11) 90000-0001', ['testa', 'frontal_medial_d'], ['testa', 'frontal_central'], ['glabela'])
  const hidden = await treat('Vera Sigilosa', '(11) 90000-0002', ['testa'])
  await api.post(`/patients/${hidden.id}/anonymize`)

  await page.goto('/estoque')
  const row = lotRow(page, 'TX-1')
  const people = button(row, 'Pacientes do lote TX-1')
  await expect(people).toHaveText('Pacientes')
  await people.click()
  const recall = page.getByRole('dialog', { name: 'Pacientes do lote TX-1' })
  // uma linha por pessoa: três pontos da mesma sessão não viram três linhas
  await expect(recall.locator('tbody tr')).toHaveCount(2)
  await expect(recall.locator('tbody tr').filter({ hasText: 'Clara Nunes' })).toContainText('6 U')
  await expect(recall.locator('tbody tr').filter({ hasText: 'Clara Nunes' })).toContainText('Testa 4 U, Glabela 2 U')
  await expect(recall.locator('tbody tr').filter({ hasText: 'Clara Nunes' })).toContainText('Frontal medial D, Frontal central')
  await expect(recall.locator('tbody tr').filter({ hasText: 'Clara Nunes' })).toContainText('(11) 90000-0001')
  await expect(recall.locator('tbody tr').filter({ hasText: 'Dados ocultos' })).toContainText('2 U')
  await expect(recall).not.toContainText('Vera')
  await expect(recall).not.toContainText('90000-0002')
  await button(recall, 'Fechar').click()
  await expect(people).toBeFocused()

  const more = button(row, 'Mais ações do lote TX-1')
  await more.click()
  await button(row, 'Histórico do lote TX-1').click()
  const history = page.getByRole('dialog', { name: 'Histórico do lote TX-1' })
  await expect(history.getByRole('listitem')).toHaveCount(5)
  await expect(history.getByRole('listitem').first()).toContainText('Baixa −2 U')
  await expect(history.getByRole('listitem').first()).toContainText('saldo 92 U')
  await expect(history.getByRole('listitem').last()).toContainText('Entrada +100 U')
  await expect(history.getByRole('listitem').last()).toContainText('Profissional E2E')
  await page.keyboard.press('Escape')
  await expect(history).toHaveCount(0)
  await expect(more).toBeFocused()

  await more.click()
  await button(row, 'Ajustar saldo do lote TX-1').click()
  const adjust = page.getByRole('dialog', { name: 'Ajustar saldo do lote TX-1' })
  await adjust.getByLabel('Novo saldo (U)').fill('muito')
  await adjust.getByLabel('Motivo do ajuste').fill('Contagem')
  await button(adjust, 'Salvar').click()
  await expect(adjust.getByRole('alert')).toContainText('Saldo inválido. Digite um número')
  await button(adjust, 'Cancelar').click()
  await expect(more).toBeFocused()
  expect(errors).toEqual([])
})

test('desativar fica no menu do produto, recolhe o produto e dá para desfazer', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  await stock(api, { brand: 'Marca A', name: 'Em uso' }, ['A-1', 200, 5])
  await stock(api, { brand: 'Marca B', name: 'Antigo' }, ['B-1', 200, 5])
  await page.goto('/estoque')
  const old = section(page, 'Marca B Antigo')
  const deactivate = async () => {
    await button(old, 'Mais ações de Marca B Antigo').click()
    await button(old, 'Desativar Marca B Antigo').click()
    await expect(toast(page, 'Produto desativado')).toBeVisible()
    await expect(old).toHaveCount(0)
  }

  await deactivate()
  await expect(page.getByText('1 produto e 1 lote com saldo.')).toBeVisible()
  await button(toast(page, 'Produto desativado'), 'Desfazer').click()
  await expect(old).toBeVisible()

  await deactivate()
  await page.reload()
  await expect(section(page, 'Marca A Em uso')).toBeVisible()
  await expect(old).toHaveCount(0)
  await button(page, 'Mostrar 1 produto desativado').click()
  await expect(old).toContainText('Desativado')
  await expect(lotRow(page, 'B-1')).toBeVisible()
  await button(old, 'Reativar Marca B Antigo').click()
  await expect(toast(page, 'Produto reativado')).toBeVisible()
  await expect(button(page, /produto desativado/)).toHaveCount(0)
  await expect(old).not.toContainText('Desativado')
  expect(errors).toEqual([])
})

test('busca por nome ou lote com mais de 8 produtos, também no que está recolhido', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  for (let i = 1; i <= 7; i++) await stock(api, { brand: 'Marca A', name: `Produto ${i}` }, [`P-${i}`, 200, 5])
  await stock(api, { brand: 'Marca B', name: 'Ácido hialurônico' }, ['AH-NOVO', 300, 5], ['AH-VELHO', 200, 5, 0])
  await page.goto('/estoque')
  await expect(section(page, 'Marca B Ácido hialurônico')).toBeVisible()
  const search = page.getByRole('searchbox', { name: 'Buscar por nome ou lote' })
  await expect(search).toHaveCount(0)

  const { id } = await stock(api, { brand: 'Marca C', name: 'Antigo' }, ['C-9', 200, 5])
  await api.patch(`/inventory/products/${id}`, { active: false })
  await page.reload()
  const products = page.locator('.stock-product')
  await expect(products).toHaveCount(8)

  await search.fill('acido')
  await expect(products).toHaveCount(1)
  await expect(section(page, 'Marca B Ácido hialurônico')).toBeVisible()
  await expect(lotRow(page, 'AH-VELHO')).toHaveCount(0)

  await search.fill('ah-velho')
  await expect(lotRow(page, 'AH-VELHO')).toContainText('Sem saldo')
  await expect(lotRow(page, 'AH-NOVO')).toHaveCount(0)

  await search.fill('c-9')
  await expect(section(page, 'Marca C Antigo')).toContainText('Desativado')

  await search.fill('nada disso')
  await expect(products).toHaveCount(0)
  await expect(page.getByText('Nenhum produto ou lote com “nada disso”.')).toBeVisible()
  await button(page, 'Limpar busca').click()
  await expect(products).toHaveCount(8)
  await expect(search).toBeFocused()
  expect(errors).toEqual([])
})

test('conta vazia: a tela diz por onde começar e leva ao cadastro do primeiro produto', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  await page.goto('/estoque')
  await expect(page.getByText('Nenhum produto no estoque ainda.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cadastre o primeiro produto' })).toBeVisible()
  await expect(button(page, 'Entrada de lote')).toHaveCount(0) // sem produto, não há onde entrar

  await button(page, 'Novo produto').click()
  const dialog = page.getByRole('dialog', { name: 'Novo produto' })
  await dialog.getByLabel('Marca').fill('Marca A')
  await dialog.getByLabel('Nome').fill('Volume')
  await dialog.getByLabel('Número do lote').fill('AH-1')
  await dialog.getByLabel('Validade').fill(isoIn(200))
  await dialog.getByLabel('Quantidade (ml)').fill('1')
  await button(dialog, 'Salvar').click()
  await expect(toast(page, 'Produto salvo')).toBeVisible()
  await expect(section(page, 'Marca A Volume').getByText('1 ml', { exact: true })).toBeVisible()
  await expect(button(page, 'Entrada de lote')).toBeVisible()

  // produto que ficou sem lote (vindo de fora desta tela) também diz o próximo passo
  await stock(api, { brand: 'Marca B', name: 'Sem lote' })
  await page.reload()
  await expect(section(page, 'Marca B Sem lote')).toContainText('Nenhum lote ainda. Registre o primeiro em Entrada de lote.')
  expect(errors).toEqual([])
})

test('falha ao carregar: a tela diz o que houve e tenta de novo', async ({ page }) => {
  const api = await signIn(page)
  await stock(api, { brand: 'Marca A', name: 'Volume' }, ['AH-1', 200, 5])
  let fail = true
  await page.route('**/api/inventory/lots?**', (route) => (fail ? route.fulfill({ status: 500, json: { detail: 'Falha simulada' } }) : route.continue()))
  await page.goto('/estoque')
  await expect(page.getByRole('alert')).toContainText('Falha simulada')
  await expect(page.getByRole('heading', { name: 'Estoque', exact: true })).toBeVisible()
  fail = false
  await button(page, 'Tentar de novo').click()
  await expect(section(page, 'Marca A Volume')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('lista curta, sem rolar de lado, com alvos de 44 px e o menu inteiro à vista', async ({ page }) => {
    const errors = collectPageErrors(page)
    const api = await signIn(page)
    await stock(api, { brand: 'Marca A', name: 'Toxina botulínica 100U', kind: 'toxina', unit: 'U' }, ['TX-2201', 40, 100, 62], ['TX-2207', 260, 100])
    await stock(api, { brand: 'Marca B', name: 'Ácido hialurônico Volume 1 ml' }, ['LOTE-DE-NUMERO-BEM-COMPRIDO-0123456789', 17, 10, 3], ['AH-9', 700, 12, 11.25])
    await stock(api, { brand: 'Marca C', name: 'Skinbooster 1 ml' }, ['SK-5', -13, 5, 2])
    await page.goto('/estoque')
    await expect(lotRow(page, 'TX-2201')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect((await lotRow(page, 'TX-2201').boundingBox()).height).toBeLessThanOrEqual(84)

    for (const el of await page.locator('.inventory :is(button, input, a)').all()) {
      const box = await el.boundingBox()
      expect(Math.round(box.height), await el.textContent()).toBeGreaterThanOrEqual(44)
      expect(Math.round(box.width), await el.textContent()).toBeGreaterThanOrEqual(44)
    }

    // o menu do último lote não fica atrás da barra de baixo
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await button(page, 'Mais ações do lote SK-5').click()
    const menu = await page.locator('.action-list').boundingBox()
    const bar = await page.getByRole('navigation', { name: 'Principal' }).boundingBox()
    expect(menu.y).toBeGreaterThanOrEqual(0)
    expect(menu.x).toBeGreaterThanOrEqual(0)
    expect(menu.x + menu.width).toBeLessThanOrEqual(390)
    expect(menu.y + menu.height).toBeLessThanOrEqual(bar.y)
    await expect(button(page, 'Histórico do lote SK-5')).toBeVisible()
    await button(page, 'Pacientes do lote SK-5').click()
    await expect(page.getByRole('dialog', { name: 'Pacientes do lote SK-5' })).toContainText('Nenhum paciente recebeu este lote')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
  })
})

test.describe('celular, com as barras do navegador à vista', () => {
  test.use(PHONE)

  test('entrada de lote no polegar, produto novo ao lado do título', async ({ page }) => {
    const api = await signIn(page)
    await stock(api, { brand: 'Marca A', name: 'Toxina 100U', kind: 'toxina', unit: 'U' }, ['TX-1', 260, 100])
    await page.goto('/estoque')
    await expectAtThumb(page, button(page, 'Entrada de lote'))
    const [title, product] = [await page.getByRole('heading', { name: 'Estoque' }).boundingBox(), await button(page, 'Novo produto').boundingBox()]
    expect(Math.abs(title.y + title.height / 2 - (product.y + product.height / 2)), 'na linha do título').toBeLessThan(12)
    await button(page, 'Entrada de lote').click()
    await expect(page.getByRole('dialog', { name: 'Entrada de lote' })).toBeVisible()
  })
})
