// Hoje: a fila do dia, com o próximo atendimento já aberto. O relógio do navegador para às 10h do dia do servidor.
import { expect, test } from '@playwright/test'
import { book, collectPageErrors, createPatient, createPlan, saveAnamnesis, signIn, stopClock } from './helpers.js'

test.use({ timezoneId: 'America/Sao_Paulo' })

const queue = (page) => page.getByRole('list', { name: 'Atendimentos de hoje' })
const tasks = (page) => page.getByRole('list', { name: 'Entre um atendimento e outro' })
const panel = (page, name) => page.getByRole('region', { name })

test('a fila abre no próximo atendimento, com a alergia, o mapa e o que falta', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const at = await stopClock(page, api)
  const ana = await createPatient(api, 'Ana Prado')
  const clara = await createPatient(api, 'Clara Nunes')
  await saveAnamnesis(api, clara, { alergias: 'Dipirona' })
  await createPlan(api, clara, ['testa', 'botox'], ['boca', 'preenchimento'])
  const first = await book(api, at('09:00'), { patient_id: ana.id, kind: 'Avaliação' })
  await api.post(`/appointments/${first.id}/status`, { status: 'realizado' })
  await book(api, at('11:00'), { patient_id: clara.id, kind: 'Toxina e lábios' })
  await book(api, at('14:00'), { lead_name: 'Rita Nova', lead_phone: '(11) 97777-0000' })

  await page.goto('/hoje')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(at('12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }))
  await expect(page.getByText('3 atendimentos, o próximo às 11:00.')).toBeVisible()
  await expect(queue(page).getByRole('link')).toHaveText([/09:00.*Ana Prado.*Realizado/, /11:00.*Clara Nunes.*Toxina e lábios.*A confirmar/, /14:00.*Rita Nova/])

  const open = panel(page, 'Clara Nunes, 11:00')
  await expect(open.getByRole('heading', { name: 'Clara Nunes' })).toBeVisible()
  await expect(open.getByRole('list', { name: 'Alertas clínicos' })).toContainText('Dipirona')
  await expect(open.getByRole('img', { name: /2 pontos/ })).toBeVisible()
  const before = open.getByRole('list', { name: 'Antes de começar' })
  await expect(before).toContainText('Anamnese sem assinatura')
  await expect(before).toContainText('Faltam os termos de toxina botulínica e preenchimento')
  await expect(before).toContainText('Sem foto de hoje')
  await open.getByRole('link', { name: 'Abrir ficha' }).click()
  await expect(page).toHaveURL(new RegExp(`/pacientes/${clara.id}/`))
  expect(errors).toEqual([])
})

test('o item aberto fica no endereço: recarregar e voltar devolvem a mesma tela', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  await book(api, at('11:00'), { patient_id: (await createPatient(api, 'Clara Nunes')).id })
  await book(api, at('14:00'), { patient_id: (await createPatient(api, 'Vera Dias')).id })
  await page.goto('/hoje')
  await queue(page).getByRole('link', { name: /Vera Dias/ }).click()
  await expect(panel(page, 'Vera Dias, 14:00')).toBeVisible()
  await expect(queue(page).getByRole('link', { name: /Vera Dias/ })).toHaveAttribute('aria-current', 'true')
  await page.reload()
  await expect(panel(page, 'Vera Dias, 14:00')).toBeVisible()
  await page.goBack()
  await expect(panel(page, 'Clara Nunes, 11:00')).toBeVisible()
})

test('confirmar e registrar mudam a linha sem recarregar, e dá para desfazer', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  const late = await book(api, at('09:00'), { patient_id: (await createPatient(api, 'Ana Prado')).id })
  await book(api, at('11:00'), { patient_id: (await createPatient(api, 'Clara Nunes')).id })
  await page.goto('/hoje')
  await panel(page, /Clara Nunes/).getByRole('button', { name: 'Já confirmou' }).click()
  await expect(queue(page).getByRole('link', { name: /Clara Nunes/ })).toContainText('Confirmado')

  const row = queue(page).getByRole('link', { name: /Ana Prado/ })
  await expect(row).toContainText('Falta registrar')
  await row.click()
  await panel(page, /Ana Prado/).getByRole('button', { name: 'Faltou' }).click()
  await expect(row).toContainText('Faltou')
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(row).toContainText('Falta registrar')
  await panel(page, /Ana Prado/).getByRole('button', { name: 'Compareceu' }).click()
  await expect(row).toContainText('Realizado')
  const today = await api.get('/today')
  expect(today.visits.find((v) => v.id === late.id).status).toBe('realizado')
})

test('quem ainda não é paciente vira ficha com um toque', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  await book(api, at('11:00'), { lead_name: 'Rita Nova', lead_phone: '(11) 97777-0000', kind: 'Avaliação' })
  await page.goto('/hoje')
  await panel(page, 'Rita Nova, 11:00').getByRole('button', { name: 'Cadastrar como paciente' }).click()
  await expect(page).toHaveURL(/\/pacientes\/\d+\/anamnese$/)
  await expect(page.getByRole('heading', { name: 'Rita Nova' })).toBeVisible()
})

test('a mensagem de confirmação sai pronta e não diz o procedimento', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  const patient = await api.post('/patients', { full_name: 'Camila Fontes', phone: '(11) 98037-1091' })
  await createPatient(api, 'Sem Telefone')
  await book(api, at('09:00', 1), { patient_id: patient.id, kind: 'Toxina na glabela' })
  await page.goto('/hoje')
  await tasks(page).getByRole('link', { name: /Confirmar amanhã/ }).click()
  const open = panel(page, 'Confirmar amanhã')
  await expect(open).toContainText('Toxina na glabela') // na tela pode
  const text = decodeURIComponent(await open.getByRole('link', { name: 'WhatsApp: pedir confirmação a Camila Fontes' }).getAttribute('href'))
  expect(text).toMatch(/^https:\/\/wa\.me\/5511980371091\?text=Olá, Camila! .*amanhã, .*às 09:00/)
  expect(text).not.toMatch(/toxina|glabela/i)

  await open.getByRole('button', { name: 'Camila Fontes já confirmou' }).click()
  await expect(open).toContainText('Confirmado')
  await expect(tasks(page).getByRole('link', { name: /Confirmar amanhã/ })).toContainText('Todos confirmados')
  await page.goto('/hoje') // resolvida, a tarefa sai da fila na próxima visita
  await expect(page.getByText('Nenhum atendimento hoje.')).toBeVisible()
  await expect(tasks(page)).toHaveCount(0)
})

test('dados ocultos: a fila não mostra nome, telefone nem o detalhe do alerta', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  const patient = await api.post('/patients', { full_name: 'Maria Sigilosa', phone: '(11) 98888-7777' })
  await saveAnamnesis(api, patient, { alergias: 'Látex' })
  await book(api, at('11:00'), { patient_id: patient.id, notes: 'Filha da Joana' })
  await api.post(`/patients/${patient.id}/anonymize`)
  await page.goto('/hoje')
  const open = panel(page, 'Dados ocultos, 11:00')
  await expect(open.getByRole('list', { name: 'Alertas clínicos' })).toContainText('Alergia')
  await expect(page.locator('main')).not.toContainText(/Sigilosa|98888|Látex|Joana/)
  await expect(open.getByRole('link', { name: /confirmação/ })).toHaveCount(0)
})

test('dia livre convida a marcar um horário, sem sair da tela', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  await createPatient(api, 'Clara Nunes')
  await page.goto('/hoje')
  await expect(page.getByText('Nenhum atendimento hoje.')).toBeVisible()
  await page.getByRole('button', { name: 'Agendar', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo agendamento' })
  await dialog.getByRole('combobox', { name: 'Paciente' }).fill('clara')
  await page.keyboard.press('Enter') // Enter escolhe quem está marcado
  await dialog.getByLabel('Dia').fill(at('12:00').toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }))
  await dialog.getByRole('group', { name: 'Horários livres' }).getByRole('button', { name: '16:00' }).click()
  await dialog.getByRole('button', { name: 'Agendar', exact: true }).click()
  await expect(page.getByText(/^Agendado: Clara Nunes, .*, às 16:00$/)).toBeVisible()
  await expect(panel(page, 'Clara Nunes, 16:00')).toBeVisible()
})

test('primeiro acesso: a tela inicial mostra por onde começar', async ({ page }) => {
  await signIn(page)
  await page.goto('/')
  await expect(page).toHaveURL(/\/hoje$/)
  await expect(page.getByRole('heading', { name: 'Primeiros passos' })).toBeVisible()
  await page.getByRole('button', { name: 'Novo paciente' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('valores em aberto levam ao orçamento, não à lista inteira', async ({ page }) => {
  const api = await signIn(page)
  const clara = await createPatient(api, 'Clara Nunes')
  const budget = await api.post('/finance/budgets', { patient_id: clara.id, items: [{ description: 'Consulta', quantity: 1, unit: '', unit_price_cents: 80_000 }] })
  await api.post(`/finance/budgets/${budget.id}/status`, { status: 'aprovado' })
  await page.goto('/hoje?item=valores')
  const open = panel(page, 'Valores em aberto')
  await expect(open.getByRole('link', { name: 'Clara Nunes', exact: true })).toHaveAttribute('href', `/pacientes/${clara.id}`)
  await open.getByRole('link', { name: `Abrir orçamento nº ${budget.id} de Clara Nunes` }).click()
  await expect(page.getByRole('dialog', { name: `Orçamento nº ${budget.id}` })).toBeVisible()
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('o atendimento abre logo abaixo da linha dele, e a página não rola de lado', async ({ page }) => {
    const api = await signIn(page)
    const at = await stopClock(page, api)
    await book(api, at('11:00'), { patient_id: (await createPatient(api, 'Maria Aparecida de Albuquerque Vasconcelos')).id, kind: 'Toxina' })
    await book(api, at('14:00'), { patient_id: (await createPatient(api, 'Vera Dias')).id })
    await page.goto('/hoje')
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Hoje' })).toHaveAttribute('aria-current', 'page')
    const vera = queue(page).getByRole('link', { name: /Vera Dias/ })
    await vera.click()
    const open = panel(page, 'Vera Dias, 14:00')
    await expect(open).toBeInViewport()
    const [row, detail] = [await vera.boundingBox(), await open.boundingBox()]
    expect(detail.y - (row.y + row.height)).toBeLessThan(24)
    expect(detail.width).toBe(390)
    await expect(page.getByRole('region')).toHaveCount(1)
    await vera.click() // tocar de novo fecha
    await expect(page.getByRole('region')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })

  test('a tarefa do fim da fila abre onde foi tocada, já no primeiro toque', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    const api = await signIn(page)
    const at = await stopClock(page, api)
    for (const time of ['11:00', '12:00', '13:00', '14:00', '15:00', '16:00']) await book(api, at(time), { lead_name: `Visita das ${time}` })
    const clara = await createPatient(api, 'Clara Nunes')
    const budget = await api.post('/finance/budgets', { patient_id: clara.id, items: [{ description: 'Consulta', quantity: 1, unit: '', unit_price_cents: 80_000 }] })
    await api.post(`/finance/budgets/${budget.id}/status`, { status: 'aprovado' })
    await page.goto('/hoje')
    await expect(queue(page)).toBeVisible()
    await tasks(page).getByRole('link', { name: /Valores em aberto/ }).click()
    await expect(panel(page, 'Valores em aberto').getByRole('link', { name: 'Clara Nunes', exact: true })).toBeInViewport({ ratio: 1 })
  })

  test('atendimentos encerrados ficam recolhidos, para o próximo aparecer sem rolar', async ({ page }) => {
    const api = await signIn(page)
    const at = await stopClock(page, api)
    for (const [i, time] of ['07:00', '08:00', '09:00'].entries()) {
      const { id } = await book(api, at(time), { lead_name: `Encerrado ${i + 1}` })
      await api.post(`/appointments/${id}/status`, { status: 'realizado' })
    }
    await book(api, at('11:00'), { patient_id: (await createPatient(api, 'Clara Nunes')).id })
    await page.goto('/hoje')
    await expect(panel(page, 'Clara Nunes, 11:00')).toBeInViewport()
    await expect(queue(page)).not.toContainText('Encerrado')
    await page.getByRole('button', { name: 'Mostrar 3 encerrados' }).click()
    await expect(queue(page).locator('.queue-row')).toHaveText([/Encerrado 1/, /Encerrado 2/, /Encerrado 3/, /Clara Nunes/])
  })
})
