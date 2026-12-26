// Financeiro: o mês em uma frase, as abas no endereço, a lista que abre pela linha toda e o orçamento no celular.
import { expect, test } from '@playwright/test'
import { PHONE, blockFaceDetection, collectPageErrors, createPatient, createPlan, expectAtThumb, holdRequests, signIn } from './helpers.js'

test.use({ timezoneId: 'America/Sao_Paulo' })

const nameOf = (date, style = { month: 'long' }) => date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', ...style })
const thisMonth = nameOf(new Date())
const item = (description, cents, quantity = 1, unit = '') => ({ description, quantity, unit, unit_price_cents: cents })
const list = (page) => page.getByRole('list', { name: 'Orçamentos' })
const row = (page, name) => list(page).getByRole('listitem').filter({ hasText: name })
const open = (page, budget) => page.getByRole('button', { name: `Abrir orçamento nº ${budget.id}`, exact: true })

/** Orçamento de R$ 1.000,00 pela API. status: aprovado, recusado...; payments: [[centavos, forma, data]]. */
async function makeBudget(api, name, { items = [item('Consulta', 100_000)], status, payments = [] } = {}) {
  const patient = await createPatient(api, name)
  const budget = await api.post('/finance/budgets', { patient_id: patient.id, items })
  if (status) await api.post(`/finance/budgets/${budget.id}/status`, { status })
  for (const [amount_cents, method = 'pix', paid_at = null] of payments) {
    await api.post(`/finance/budgets/${budget.id}/payments`, { amount_cents, method, paid_at })
  }
  return budget
}

test('o mês em uma frase no alto, e ela acompanha um pagamento novo', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  await makeBudget(api, 'Clara Nunes', { status: 'aprovado', payments: [[40_000]] })
  const vera = await makeBudget(api, 'Vera Dias', { status: 'aprovado' })
  await makeBudget(api, 'Rita Rascunho')

  await page.goto('/financeiro')
  await expect(page.getByText(`R$ 400,00 recebidos em ${thisMonth}, até hoje. Faltam R$ 1.600,00 em 2 orçamentos aprovados.`)).toBeVisible()

  await open(page, vera).click()
  const dialog = page.getByRole('dialog', { name: `Orçamento nº ${vera.id}` })
  await dialog.getByRole('button', { name: 'Registrar pagamento' }).click() // o valor sugerido é o que falta
  await expect(page.getByText('Pagamento registrado.', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Fechar', exact: true }).click()
  await expect(row(page, 'Vera Dias')).toContainText('Quitado')
  await expect(page.getByText(`R$ 1.400,00 recebidos em ${thisMonth}, até hoje. Faltam R$ 600,00 em 1 orçamento aprovado.`)).toBeVisible()
  expect(errors).toEqual([])
})

test('conta vazia e mês sem pagamento têm frase própria', async ({ page }) => {
  const api = await signIn(page)
  await page.goto('/financeiro')
  await expect(page.getByText('Nada a receber ainda. Com o primeiro orçamento aprovado, os valores do mês aparecem aqui.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Nenhum orçamento ainda' })).toBeVisible()
  await expect(page.getByRole('tabpanel').getByRole('link', { name: 'Ver pacientes' })).toHaveAttribute('href', '/pacientes')

  await makeBudget(api, 'Clara Nunes', { status: 'aprovado' })
  await page.reload()
  await expect(page.getByText(`Nenhum pagamento em ${thisMonth}, até hoje. Faltam R$ 1.000,00 em 1 orçamento aprovado.`)).toBeVisible()
})

test('a linha diz quanto falta, e tocar em qualquer ponto dela abre o orçamento', async ({ page }) => {
  const api = await signIn(page)
  const clara = await makeBudget(api, 'Clara Nunes', { status: 'aprovado', payments: [[40_000]] })
  await makeBudget(api, 'Vera Dias', { status: 'aprovado', payments: [[100_000]] })
  await makeBudget(api, 'Rita Rascunho')
  await makeBudget(api, 'Otávio Recusado', { status: 'recusado' })

  await page.goto('/financeiro')
  await expect(list(page).getByRole('listitem')).toHaveCount(4)
  await expect(row(page, 'Clara Nunes')).toContainText('Total de R$ 1.000,00')
  await expect(row(page, 'Clara Nunes')).toContainText('Aprovado')
  await expect(row(page, 'Clara Nunes')).toContainText('Faltam R$ 600,00')
  await expect(row(page, 'Vera Dias')).toContainText('Quitado')
  for (const [name, state] of [['Rita Rascunho', 'Rascunho'], ['Otávio Recusado', 'Recusado']]) {
    await expect(row(page, name).locator('.chip')).toHaveText(state)
    await expect(row(page, name)).not.toContainText(/Faltam|Quitado/)
  }

  await row(page, 'Clara Nunes').click({ position: { x: 60, y: 16 } }) // em cima do nome
  const dialog = page.getByRole('dialog', { name: `Orçamento nº ${clara.id}` })
  await expect(dialog.locator('.fin-sum')).toContainText('Falta receber')
  await expect(dialog.locator('.fin-sum .due dd')).toHaveText('R$ 600,00')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(open(page, clara)).toBeFocused()

  // o filtro troca a lista
  await page.getByRole('button', { name: 'Recusados' }).click()
  await expect(list(page).getByRole('listitem')).toHaveCount(1)
  await expect(row(page, 'Otávio Recusado')).toBeVisible()
})

test('a aba fica no endereço, e voltar e avançar funcionam', async ({ page }) => {
  await signIn(page)
  const tab = (name) => page.getByRole('tab', { name })
  await page.goto('/financeiro')
  await expect(tab('Orçamentos')).toHaveAttribute('aria-selected', 'true')

  await tab('Preços').click()
  await expect(page).toHaveURL(/\/financeiro\?aba=precos$/)
  await tab('Resumo').click()
  await expect(page).toHaveURL(/\/financeiro\?aba=resumo$/)
  await page.goBack()
  await expect(tab('Preços')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('heading', { name: 'Nenhum preço cadastrado' })).toBeVisible()
  await page.goBack()
  await expect(tab('Orçamentos')).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/\/financeiro$/)
  await page.goForward()
  await expect(tab('Preços')).toHaveAttribute('aria-selected', 'true')
  await page.reload()
  await expect(tab('Preços')).toHaveAttribute('aria-selected', 'true')

  await page.goto('/financeiro?aba=nada') // aba que não existe: vale a primeira
  await expect(tab('Orçamentos')).toHaveAttribute('aria-selected', 'true')
})

test('o endereço abre um orçamento direto, e fechar limpa só essa parte', async ({ page }) => {
  const api = await signIn(page)
  const budget = await makeBudget(api, 'Clara Nunes', { status: 'aprovado' })
  const dialog = page.getByRole('dialog', { name: `Orçamento nº ${budget.id}` })

  await page.goto(`/financeiro?orcamento=${budget.id}`)
  await expect(dialog.getByText('Clara Nunes')).toBeVisible()
  await dialog.getByRole('button', { name: 'Fechar', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/financeiro$/)

  await page.goto(`/financeiro?aba=resumo&orcamento=${budget.id}`)
  await expect(dialog.getByText('Clara Nunes')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/financeiro\?aba=resumo$/)
  await expect(page.getByRole('tab', { name: 'Resumo' })).toHaveAttribute('aria-selected', 'true')

  // link velho ou digitado errado: a janela diz o que houve, ou nem abre
  await page.goto('/financeiro?orcamento=999999')
  await expect(page.getByRole('dialog').getByText('Orçamento não encontrado.')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar', exact: true }).click()
  await expect(page).toHaveURL(/\/financeiro$/)
  await page.goto('/financeiro?orcamento=abc')
  await expect(row(page, 'Clara Nunes')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('orçamento novo: o paciente é buscado como na agenda', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  for (const name of ['Clara Nunes', 'Vera Dias']) await createPatient(api, name)
  await page.goto('/financeiro')
  await page.getByRole('button', { name: 'Novo orçamento' }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo orçamento' })
  await dialog.getByLabel('Descrição do item 1').fill('Avaliação')
  await dialog.getByLabel('Preço unitário do item 1 em reais').fill('250,00')
  const create = dialog.getByRole('button', { name: 'Criar orçamento' })
  await create.click()
  await expect(dialog.getByRole('alert')).toContainText('Escolha o paciente do orçamento.')

  const who = dialog.getByRole('combobox', { name: 'Paciente' })
  await who.fill('zz')
  await expect(dialog.getByText('Nenhum paciente ativo com esse nome.')).toBeVisible()
  await who.fill('cla')
  await expect(dialog.getByRole('option'), 'orçamento é só de quem tem ficha').toHaveCount(1)
  await create.click()
  await expect(dialog.getByRole('alert')).toContainText('Escolha na lista quem é “cla”.')
  await dialog.getByRole('option', { name: 'Clara Nunes' }).click()
  await expect(dialog.getByRole('button', { name: 'Trocar' })).toBeVisible()
  await create.click()
  await expect(page.getByText('Orçamento criado como rascunho.')).toBeVisible()
  // criado, não falta salvar nada: já dá para aprovar, e fechar não pergunta por alterações
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Aprovar' })).toBeEnabled()
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(row(page, 'Clara Nunes')).toContainText('R$ 250,00')
  expect(errors).toEqual([])
})

test('o que se digita durante o "Salvando…" fica no orçamento, por salvar', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Clara Nunes')
  const items = [{ description: 'Avaliação', quantity: 1, unit_price_cents: 25000 }]
  const budget = await api.post('/finance/budgets', { patient_id: patient.id, plan_id: null, items, discount_cents: 0, notes: '' })
  await page.goto(`/financeiro?orcamento=${budget.id}`)
  const dialog = page.getByRole('dialog')
  const save = await holdRequests(page, 'PUT', `**/api/finance/budgets/${budget.id}`)
  await dialog.getByLabel('Observações (opcional)').fill('Paga em duas vezes')
  await dialog.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(dialog.getByRole('button', { name: 'Salvando…' })).toBeVisible()
  await dialog.getByLabel('Desconto em reais').fill('50,00')
  save.release()
  await expect(page.getByText('Alterações salvas.')).toBeVisible()
  await expect(dialog.getByLabel('Desconto em reais')).toHaveValue('50,00')
  await expect(dialog.getByRole('button', { name: 'Aprovar' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(dialog.getByRole('button', { name: 'Aprovar' })).toBeEnabled()
  expect((await api.get(`/finance/budgets/${budget.id}`)).total_cents).toBe(20000)
})

test.describe('voltar no navegador fecha o orçamento', () => {
  const dialogOf = (page, id) => page.getByRole('dialog', { name: `Orçamento nº ${id}` })
  const scrolled = (page) => page.evaluate(() => Math.round(window.scrollY))

  test('com o endereço digitado', async ({ page }) => {
    const api = await signIn(page)
    const budget = await makeBudget(api, 'Clara Nunes', { status: 'aprovado' })
    await page.goto('/pacientes')
    await page.goto(`/financeiro?orcamento=${budget.id}`)
    await expect(dialogOf(page, budget.id).getByText('Clara Nunes')).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/pacientes$/)
    await expect(page.getByRole('heading', { name: 'Pacientes', level: 1 })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goForward() // e avançar abre de novo
    await expect(dialogOf(page, budget.id).getByText('Clara Nunes')).toBeVisible()
  })

  test('vindo de um link de outra tela', async ({ page }) => {
    await blockFaceDetection(page)
    const api = await signIn(page)
    const patient = await createPatient(api, 'Clara Nunes')
    await createPlan(api, patient, ['testa', 'botox'])
    await page.goto(`/pacientes/${patient.id}/planejamento`)
    await page.getByRole('button', { name: 'Gerar orçamento' }).click()
    await expect(page).toHaveURL(/\/financeiro\?orcamento=\d+$/)
    const dialog = page.getByRole('dialog', { name: /^Orçamento nº \d+$/ })
    await expect(dialog.getByText('Clara Nunes')).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(new RegExp(`/pacientes/${patient.id}/planejamento$`))
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('aberto pela lista, que fica onde estava', async ({ page }) => {
    const api = await signIn(page)
    const patient = await createPatient(api, 'Clara Nunes')
    const budgets = []
    for (let i = 0; i < 14; i++) budgets.push(await api.post('/finance/budgets', { patient_id: patient.id, items: [item('Consulta', 100_000)] }))
    const [oldest] = budgets // o mais antigo é o último da lista
    await page.goto('/hoje')
    await page.goto('/financeiro')
    await open(page, oldest).scrollIntoViewIfNeeded()
    const at = await scrolled(page)
    expect(at).toBeGreaterThan(100)

    await open(page, oldest).click()
    await expect(dialogOf(page, oldest.id).getByText('Clara Nunes')).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/financeiro\\?orcamento=${oldest.id}$`))
    await expect.poll(() => scrolled(page)).toBe(at)
    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).toHaveURL(/\/financeiro$/)
    await expect.poll(() => scrolled(page)).toBe(at)

    // "Fechar" dá no mesmo, e não sobra no histórico uma volta que não faz nada
    await open(page, oldest).click()
    await dialogOf(page, oldest.id).getByRole('button', { name: 'Fechar', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).toHaveURL(/\/financeiro$/)
    await expect.poll(() => scrolled(page)).toBe(at)
    await page.goBack()
    await expect(page).toHaveURL(/\/hoje$/)
  })
})

test('resumo: cada mês tem a sua frase e as suas barras, com o valor escrito', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const now = new Date()
  const before = new Date(now.getFullYear(), now.getMonth() - 1, 12, 12)
  const day = `${before.toLocaleDateString('sv-SE')}T12:00:00`
  await makeBudget(api, 'Clara Nunes', { status: 'aprovado', payments: [[30_000, 'pix', day], [15_000, 'credito', day], [5_000, 'dinheiro']] })
  const panel = page.getByRole('tabpanel')
  const bars = (name) => panel.getByRole('list', { name }).getByRole('listitem')

  await page.goto('/financeiro?aba=resumo')
  await expect(panel.getByText(`R$ 50,00 recebidos em ${thisMonth}, até hoje. Faltam R$ 500,00 em 1 orçamento aprovado.`)).toBeVisible()
  await expect(bars('Orçamentos e pagamentos')).toHaveText([/Aprovado no mês\s*R\$ 1\.000,00/, /Recebido no mês\s*R\$ 50,00/, /Em aberto hoje\s*R\$ 500,00/])
  await expect(bars('Forma de pagamento')).toHaveText([/Dinheiro\s*R\$ 50,00/])

  await panel.getByRole('link', { name: 'Mês anterior' }).click()
  const was = nameOf(before, before.getFullYear() === now.getFullYear() ? undefined : { month: 'long', year: 'numeric' })
  await expect(panel.getByText(`R$ 450,00 recebidos em ${was}. Hoje faltam R$ 500,00 em 1 orçamento aprovado.`)).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`aba=resumo&mes=${day.slice(0, 7)}$`))
  await expect(bars('Forma de pagamento')).toHaveText([/Pix\s*R\$ 300,00/, /Crédito\s*R\$ 150,00/])
  await expect(bars('Por dia')).toHaveCount(1)
  const width = async (n) => (await bars('Forma de pagamento').nth(n).locator('i').boundingBox()).width
  expect((await width(1)) / (await width(0))).toBeCloseTo(0.5, 1)

  await page.reload()
  await expect(panel.getByRole('heading', { name: nameOf(before, { month: 'long', year: 'numeric' }) })).toBeVisible()
  await panel.getByRole('link', { name: 'Mês atual' }).click()
  await expect(panel.getByText(`R$ 50,00 recebidos em ${thisMonth}, até hoje.`)).toBeVisible()
  expect(errors).toEqual([])
})

test('preços: a linha diz o que vale; o desativado continua à vista e volta pelo menu', async ({ page }) => {
  const api = await signIn(page)
  await api.post('/finance/price-items', { name: 'Toxina por unidade', treatment: 'botox', unit_price_cents: 2500 })
  await page.goto('/financeiro?aba=precos')
  const price = page.getByRole('row', { name: /Toxina por unidade/ })
  await expect(price).toContainText('R$ 25,00 por U')
  await expect(price).toContainText('Qualquer região')

  await price.getByRole('button', { name: 'Mais opções de Toxina por unidade' }).click()
  await price.getByRole('button', { name: 'Desativar Toxina por unidade' }).click()
  await expect(page.getByText('Preço desativado.')).toBeVisible()
  await expect(price.getByText('Desativado', { exact: true })).toBeVisible()
  await price.getByRole('button', { name: 'Mais opções de Toxina por unidade' }).click()
  await price.getByRole('button', { name: 'Reativar Toxina por unidade' }).click()
  await expect(page.getByText('Preço reativado.')).toBeVisible()
  await expect(price.getByText('Desativado', { exact: true })).toHaveCount(0)
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  const noSideScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  const tooSmall = (scope) =>
    scope.locator('button:visible, input:visible, select:visible, a.btn:visible, a.icon-btn:visible').evaluateAll((els) =>
      els.map((el) => [el.getAttribute('aria-label') || el.textContent || el.type, Math.round(el.getBoundingClientRect().height)]).filter(([, height]) => height < 44),
    )

  test('nada rola de lado, e cada alvo tem 44 px', async ({ page }) => {
    const api = await signIn(page)
    await makeBudget(api, 'Maria Aparecida dos Santos Oliveira', { status: 'aprovado', payments: [[40_000]] })
    await makeBudget(api, 'Rita Rascunho')
    await api.post('/finance/price-items', { name: 'Toxina por unidade', treatment: 'botox', unit_price_cents: 2500 })
    await api.post('/finance/price-items', { name: 'Botox — Terço superior completo', treatment: 'botox', pricing: 'terco', group: 'superior', unit_price_cents: 120_000 })
    for (const [aba, ready] of [['orcamentos', 'Rita Rascunho'], ['precos', 'Toxina por unidade'], ['resumo', 'Forma de pagamento']]) {
      await page.goto(`/financeiro?aba=${aba}`)
      await expect(page.getByRole('tabpanel').getByText(ready)).toBeVisible()
      await noSideScroll(page)
      expect(await tooSmall(page.locator('.finance'))).toEqual([])
    }
  })

  test('no orçamento, as ações ficam à vista com a lista de itens inteira na tela', async ({ page }) => {
    const api = await signIn(page)
    const items = Array.from({ length: 12 }, (_, i) => item(`Botox — Região de número ${i + 1}`, 4500, 4, 'U'))
    const draft = await makeBudget(api, 'Rita Rascunho', { items })
    const approved = await makeBudget(api, 'Clara Nunes', { items, status: 'aprovado', payments: [[10_000]] })
    const fits = (dialog) => dialog.evaluate((el) => el.scrollWidth - el.clientWidth)

    await page.goto(`/financeiro?orcamento=${draft.id}`)
    let dialog = page.getByRole('dialog', { name: `Orçamento nº ${draft.id}` })
    await expect(dialog.getByLabel('Descrição do item 1', { exact: true })).toBeInViewport()
    for (const name of ['Fechar', 'Salvar alterações', 'Aprovar']) {
      await expect(dialog.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
    }
    expect(await fits(dialog)).toBeLessThanOrEqual(0)
    expect(await tooSmall(dialog)).toEqual([])
    // o último campo não fica atrás da barra de ações ao receber o foco
    const last = dialog.getByLabel('Preço unitário do item 12 em reais')
    await last.focus()
    const field = await last.boundingBox()
    const bar = await dialog.locator('.fin-actions').boundingBox()
    expect(field.y + field.height).toBeLessThanOrEqual(bar.y)

    await page.goto(`/financeiro?orcamento=${approved.id}`)
    dialog = page.getByRole('dialog', { name: `Orçamento nº ${approved.id}` })
    await expect(dialog.getByRole('button', { name: 'Fechar', exact: true })).toBeInViewport({ ratio: 1 })
    expect(await fits(dialog)).toBeLessThanOrEqual(0)
    expect(await tooSmall(dialog)).toEqual([])
  })
})

test.describe('celular, com as barras do navegador à vista', () => {
  test.use(PHONE)

  test('orçamento e preço novos no polegar, e os filtros numa linha que rola', async ({ page }) => {
    const api = await signIn(page)
    await makeBudget(api, 'Clara Nunes')
    await page.goto('/financeiro')
    await expectAtThumb(page, page.getByRole('button', { name: 'Novo orçamento' }))
    const filters = page.getByRole('group', { name: 'Filtrar por situação' })
    const tops = await filters.getByRole('button').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().top)))
    expect(tops).toHaveLength(5)
    expect(new Set(tops).size, 'linhas de filtro').toBe(1)
    await filters.getByRole('button', { name: 'Cancelados' }).click()
    await expect(filters.getByRole('button', { name: 'Cancelados' })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

    await page.getByRole('tab', { name: 'Preços' }).click()
    await expectAtThumb(page, page.getByRole('button', { name: 'Novo preço' }).first())
  })

  test('o menu do último preço abre para cima, inteiro à vista', async ({ page }) => {
    const api = await signIn(page)
    for (let i = 1; i <= 7; i++) await api.post('/finance/price-items', { name: `Preço ${i}`, treatment: 'botox', region: ['testa', 'glabela', 'malar', 'nariz', 'mento', 'boca', 'temporas'][i - 1], unit_price_cents: 1000 })
    await page.goto('/financeiro?aba=precos')
    await expect(page.getByRole('row', { name: /Preço 7/ })).toBeVisible()
    const more = page.getByRole('button', { name: /^Mais opções de/ }).last()
    // a linha encostada na barra de baixo, onde o menu não cabe embaixo
    await more.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom - (innerHeight - 90)))
    await more.click()
    const menu = await page.locator('.action-list').boundingBox()
    const bar = await page.getByRole('navigation', { name: 'Principal' }).boundingBox()
    expect(menu.y).toBeGreaterThanOrEqual(0)
    expect(menu.y + menu.height).toBeLessThanOrEqual(bar.y)
  })
})
