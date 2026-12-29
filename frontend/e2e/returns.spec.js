// Retornos: quem já pode voltar, em uma frase e em linhas, com o WhatsApp à mão e os prazos explicados no fim.
import { expect, test } from '@playwright/test'
import { PHONE, collectPageErrors, createPatient, signIn } from './helpers.js'

const defaults = { toxina: 120, bioestimulador: 180, preenchedor: 365, skinbooster: 90 }

/** Um item como o servidor manda. A API não aplica plano com data passada, então a lista com vencidos é simulada. */
const item = (patient_id, patient_name, days_overdue, more = {}) => ({
  patient_id, patient_name, phone: '(11) 98555-2365', kind: 'toxina', last_applied_at: '2026-07-26T15:00:00Z', due_on: '2026-11-23',
  days_overdue, status: days_overdue > 0 ? 'vencido' : 'proximo', interval_days: 120, interval_source: 'padrao',
  message: `Olá, ${patient_name.split(' ')[0]}! Podemos marcar uma avaliação de retorno?`, ...more,
})
const serve = (page, ...items) => page.route('**/api/returns?*', (route) => route.fulfill({ json: { items, defaults } }))
const rows = (page) => page.getByRole('list', { name: 'Pacientes para retorno' }).getByRole('listitem')

test('a frase traz os números, e cada linha o prazo, o que foi feito e o WhatsApp', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const clara = await createPatient(api, 'Clara Nunes')
  await serve(
    page,
    item(clara.id, 'Clara Nunes', 31),
    item(9002, 'Vera Dias', 1, { kind: 'bioestimulador', phone: '' }),
    item(9003, 'Rita Prado', -21, { kind: 'preenchedor', phone: '98555' }),
  )
  await page.goto('/retornos')
  await expect(page.getByText('2 pacientes com o retorno vencido e 1 que vence nos próximos 30 dias.')).toBeVisible()
  await expect(rows(page)).toHaveText([
    /Clara Nunes.*Vencido há 31 dias.*Toxina, última aplicação em 26\/07\/2026.*\(11\) 98555-2365.*WhatsApp/,
    /Vera Dias.*Vencido há 1 dia.*Bioestimulador, última aplicação.*Sem telefone/,
    /Rita Prado.*Vence em 21 dias.*Preenchedor, última aplicação.*Telefone incompleto/,
  ])

  const whatsapp = page.getByRole('link', { name: 'Abrir WhatsApp com Clara Nunes' })
  expect(decodeURIComponent(await whatsapp.getAttribute('href'))).toBe('https://wa.me/5511985552365?text=Olá, Clara! Podemos marcar uma avaliação de retorno?')
  await expect(page.getByRole('link', { name: /Abrir WhatsApp/ })).toHaveCount(1) // sem telefone que sirva, sem botão que não funciona
  await page.getByRole('button', { name: 'Copiar mensagem para Vera Dias' }).click()
  await expect(page.getByText('Mensagem copiada')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Olá, Vera! Podemos marcar uma avaliação de retorno?')

  await page.getByRole('link', { name: 'Clara Nunes', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/pacientes/${clara.id}/`))
  expect(errors).toEqual([])
})

test('dá para ver só os vencidos ou só os próximos; com um tipo só, não há o que filtrar', async ({ page }) => {
  await signIn(page)
  await serve(page, item(9001, 'Clara Nunes', 31), item(9002, 'Vera Dias', -21))
  await page.goto('/retornos')
  const filters = page.getByRole('group', { name: 'Filtrar retornos' })
  await expect(filters.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true')
  await filters.getByRole('button', { name: 'Próximos 30 dias' }).click()
  await expect(rows(page)).toHaveText([/Vera Dias/])
  await filters.getByRole('button', { name: 'Vencidos' }).click()
  await expect(rows(page)).toHaveText([/Clara Nunes/])

  // quem estava no filtro foi atendido: ao atualizar, a lista mostra o que sobrou em vez de ficar vazia
  await page.unroute('**/api/returns?*')
  await serve(page, item(9002, 'Vera Dias', -21))
  await page.getByRole('button', { name: 'Atualizar' }).click()
  await expect(page.getByText('Nenhum retorno vencido e 1 que vence nos próximos 30 dias.')).toBeVisible()
  await expect(rows(page)).toHaveText([/Vera Dias/])
  await expect(filters).toHaveCount(0)
})

test('sem retornos, a tela ensina de onde eles vêm e deixa os prazos no fim', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const own = await api.post('/inventory/products', { brand: 'Marca E2E', name: 'Toxina 100U', kind: 'toxina', unit: 'U' })
  await api.patch(`/inventory/products/${own.id}`, { return_interval_days: 75 })
  await api.post('/inventory/products', { brand: 'Marca E2E', name: 'Volume 1 ml', kind: 'preenchedor', unit: 'ml' })
  await page.goto('/retornos')
  await expect(page.getByText('Nenhum retorno vencido nem para vencer nos próximos 30 dias.')).toBeVisible()
  const lesson = page.getByText(/Quando você marca um plano como aplicado, o prazo do tratamento começa a contar/)
  await expect(lesson).toBeVisible()
  await expect(page.getByRole('link', { name: 'Abrir pacientes' })).toHaveAttribute('href', '/pacientes')

  const note = page.getByRole('note')
  await expect(note).toHaveText('Os prazos são lembretes de atendimento, não recomendação clínica. Quem decide o retorno é você.')
  expect((await note.boundingBox()).y).toBeGreaterThan((await lesson.boundingBox()).y)

  const table = page.getByRole('table', { name: 'Intervalos por produto' })
  await expect(table).toBeHidden()
  await page.getByText('Ver os intervalos').click()
  await expect(page.getByText(/120 dias para toxina, 180 para bioestimulador, 365 para preenchedor e 90 para skinbooster/)).toBeVisible()
  await expect(table.getByRole('row').filter({ hasText: 'Toxina 100U' })).toContainText(/do produto.*75 dias/)
  await expect(table.getByRole('row').filter({ hasText: 'Volume 1 ml' })).toContainText(/padrão do tipo.*365 dias/)
  expect(errors).toEqual([])
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('nada rola de lado e tudo o que se toca tem 44 px', async ({ page }) => {
    await signIn(page)
    await serve(page, item(9001, 'Maria Aparecida de Albuquerque Vasconcelos Figueiredo', 131), item(9002, 'Vera Dias', -21, { phone: '' }))
    await page.goto('/retornos')
    await expect(rows(page)).toHaveCount(2)
    await page.getByText('Ver os intervalos').click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    const small = await page.locator('main :is(a, button, summary)').evaluateAll((all) =>
      all.map((el) => [el.textContent.trim() || el.ariaLabel, el.getBoundingClientRect()]).filter(([, box]) => box.height < 44 || box.width < 44).map(([name]) => name),
    )
    expect(small).toEqual([])
  })
})

test.describe('celular, com as barras do navegador à vista', () => {
  test.use(PHONE)

  test('o retorno é marcado ali mesmo, e o paciente sai da lista', async ({ page }) => {
    const api = await signIn(page)
    const clara = await createPatient(api, 'Clara Nunes')
    await serve(page, item(clara.id, 'Clara Nunes', 31), item(9002, 'Dados ocultos', -21, { phone: '' }))
    await page.goto('/retornos')
    await expect(rows(page)).toHaveCount(2)
    await expect(rows(page).last().getByRole('button', { name: /Agendar/ }), 'dados ocultos').toHaveCount(0)
    await rows(page).first().getByRole('button', { name: 'Agendar retorno de Clara Nunes' }).click()

    const form = page.getByRole('dialog', { name: 'Novo agendamento' })
    await expect(form).toContainText('Clara Nunes')
    await expect(form.getByLabel('Procedimento')).toHaveValue('Retorno')
    await serve(page, item(9002, 'Dados ocultos', -21, { phone: '' })) // quem já tem horário não entra na lista
    await form.getByRole('button', { name: 'Agendar', exact: true }).click()
    await expect(form).toHaveCount(0)
    await expect(rows(page)).toHaveCount(1)
    await expect(page.locator('.toast')).toContainText('Clara Nunes')
    expect((await api.get(`/patients/${clara.id}/overview`)).next_appointment).toBeTruthy()
  })
})
