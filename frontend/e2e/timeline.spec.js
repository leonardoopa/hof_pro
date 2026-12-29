// Histórico: os meses, o dia uma vez só, o que ainda vai acontecer à parte e o filtro por tipo no endereço.
import { expect, test } from '@playwright/test'
import { book, collectPageErrors, createPatient, createPlan, signIn, stopClock } from './helpers.js'

test.use({ timezoneId: 'America/Sao_Paulo' })

const open = (page, patient, query = '') => page.goto(`/pacientes/${patient.id}/historico${query}`)
const history = (page) => page.locator('.timeline')
const filter = (page) => page.getByRole('group', { name: 'Mostrar' })
const inFull = (date, options) => date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', ...options })

test('o dia aparece uma vez, com o que houve nele, e a linha inteira abre a etapa', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const at = await stopClock(page, api)
  const patient = await createPatient(api, 'Clara Nunes')
  for (const time of ['09:00', '11:00']) await book(api, at(time, -40), { patient_id: patient.id, kind: `Visita das ${time}` })
  await createPlan(api, patient, ['testa', 'botox'])

  await open(page, patient)
  const old = at('12:00', -40)
  await expect(history(page).getByText(`3 registros, desde ${inFull(old, { day: 'numeric', month: 'long', year: 'numeric' })}.`)).toBeVisible()
  const month = page.getByRole('region', { name: inFull(old, { month: 'long', year: 'numeric' }) })
  const days = month.getByRole('heading', { level: 3 })
  await expect(days).toHaveCount(1)
  await expect(days).toHaveText(new RegExp(`^${Number(inFull(old, { day: 'numeric' }))}`))
  await expect(days).toHaveAccessibleName(new RegExp(`${inFull(old, { day: 'numeric', month: 'long' })}$`))
  await expect(month.getByRole('link')).toHaveText([/Visita das 11:00.*Agendado.*11:00/, /Visita das 09:00.*Agendado.*09:00/])
  await expect(history(page)).not.toContainText('·')

  const line = history(page).getByRole('link', { name: /Plano facial/ })
  await line.click({ position: { x: (await line.boundingBox()).width - 8, y: 8 } }) // longe do texto
  await expect(page).toHaveURL(new RegExp(`/pacientes/${patient.id}/planejamento$`))
  expect(errors).toEqual([])
})

test('o que ainda vai acontecer fica à parte, no alto, do mais próximo ao mais distante', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  const patient = await createPatient(api, 'Clara Nunes')
  const visit = (when, kind) => book(api, when, { patient_id: patient.id, kind })
  await visit(at('10:00', 30), 'Lábios')
  await visit(at('15:30', 3), 'Revisão')
  await visit(at('09:00', -7), 'Avaliação')
  const off = await visit(at('08:00', 5), 'Desmarcado')
  await api.post(`/appointments/${off.id}/status`, { status: 'cancelado' })

  await open(page, patient)
  await expect(history(page).getByRole('heading', { level: 2 }).first()).toHaveText('Ainda vai acontecer')
  const next = page.getByRole('region', { name: 'Ainda vai acontecer' })
  await expect(next.getByRole('link')).toHaveText([/Agendamento: Revisão.*15:30/, /Agendamento: Lábios.*10:00/])
  await expect(next.getByRole('heading', { level: 3 }).first()).toContainText(inFull(at('12:00', 3), { day: '2-digit', month: '2-digit' }))
  // O cancelado já não vai acontecer: fica na lista de baixo, com os outros registros.
  await expect(history(page).getByRole('link', { name: /Desmarcado.*Cancelado/ })).toBeVisible()
  await expect(history(page).getByText(/^2 registros, desde/)).toBeVisible()
})

test('filtro por tipo: só com mais de 8 registros, só com o que existe, e fica no endereço', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  const patient = await createPatient(api, 'Clara Nunes')
  for (let day = 1; day <= 7; day++) await book(api, at('09:00', -day), { patient_id: patient.id })
  await createPlan(api, patient, ['testa', 'botox'])
  const lines = history(page).getByRole('link')

  await open(page, patient, '?tipo=plano') // 8 registros: sem filtro na tela, o do endereço também não vale
  await expect(lines).toHaveCount(8)
  await expect(filter(page)).toHaveCount(0)

  await createPlan(api, patient, ['boca', 'preenchimento'])
  await open(page, patient)
  await expect(lines).toHaveCount(9)
  await expect(filter(page).getByRole('button')).toHaveText(['Tudo', 'Agendamentos', 'Planos'])
  await filter(page).getByRole('button', { name: 'Planos' }).click()
  await expect(page).toHaveURL(/historico\?tipo=plano$/)
  await expect(lines).toHaveCount(2)
  await page.reload()
  await expect(filter(page).getByRole('button', { name: 'Planos' })).toHaveAttribute('aria-pressed', 'true')
  await expect(lines).toHaveCount(2)
  await filter(page).getByRole('button', { name: 'Tudo' }).click()
  await expect(page).toHaveURL(/historico$/)
  await expect(lines).toHaveCount(9)
})

test('dados ocultos: o histórico continua, com o aviso e sem o texto livre', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Clara Nunes')
  await api.post(`/patients/${patient.id}/plans`, { title: 'Lábios da Clara', points: [] })
  await api.post(`/patients/${patient.id}/anonymize`)
  await open(page, patient)
  await expect(history(page)).toContainText('nomes, textos livres e fotos ficam de fora')
  await expect(history(page).getByRole('link', { name: /Plano facial/ })).toBeVisible()
  await expect(history(page)).not.toContainText('Clara')
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('os tipos correm numa linha só, com o escolhido à vista, e a página não rola de lado', async ({ page }) => {
    const api = await signIn(page)
    const at = await stopClock(page, api)
    const patient = await createPatient(api, 'Clara Nunes')
    for (let day = 1; day <= 6; day++) await book(api, at('09:00', -day), { patient_id: patient.id })
    const plan = await createPlan(api, patient, ['testa', 'botox'])
    await api.post(`/patients/${patient.id}/adverse-events`, { kind: 'edema', severity: 'leve', onset_at: at('09:00', -1).toISOString() })
    await api.post('/finance/price-items', { name: 'Botox por unidade', treatment: 'botox', unit_price_cents: 2500 })
    await api.post(`/finance/budgets/from-plan/${plan.id}`)

    await open(page, patient, '?tipo=orcamento')
    const buttons = filter(page).getByRole('button')
    await expect(buttons).toHaveText(['Tudo', 'Agendamentos', 'Planos', 'Intercorrências', 'Orçamentos'])
    await expect(buttons.last()).toBeInViewport({ ratio: 1 })
    expect(new Set(await buttons.evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)))).size).toBe(1)
    expect((await history(page).getByRole('link').first().boundingBox()).height).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })
})
