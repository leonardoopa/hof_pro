// Agenda: semana no computador, dia no celular. O horário tocado vira agendamento e a confirmação sai pelo WhatsApp.
import { expect, test } from '@playwright/test'
import { book, collectPageErrors, createPatient, createPlan, signIn, stopClock } from './helpers.js'

test.use({ timezoneId: 'America/Sao_Paulo' })

const view = (page, name) => page.getByRole('group', { name: 'Visão' }).getByRole('button', { name })
const columns = (page) => page.locator('.agenda-day')
const block = (page, name) => page.locator('.agenda-appt').filter({ hasText: name })
const longDay = (date) => date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

/** Clica no horário (em horas: 14.5 = 14h30) da coluna do dia, um pouco abaixo da linha. */
async function clickHour(page, column, hour) {
  const box = await column.boundingBox()
  await column.click({ position: { x: box.width / 2, y: ((hour - 7 + 0.1) / 14) * box.height } })
}

test('no computador abre na semana; o dia aberto fica no endereço', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const at = await stopClock(page, api)
  const clara = await createPatient(api, 'Clara Nunes')
  await createPlan(api, clara, ['testa', 'botox'], ['glabela', 'botox'])
  await book(api, at('11:00'), { patient_id: clara.id, kind: 'Lábios' })
  await book(api, at('14:00'), { lead_name: 'Rita Nova', lead_phone: '(11) 97777-0000' })

  await page.goto('/agenda')
  await expect(view(page, 'Semana')).toHaveAttribute('aria-pressed', 'true')
  await expect(columns(page)).toHaveCount(7)
  await expect(page.getByText('2 atendimentos, 2 a confirmar.')).toBeVisible()
  await expect(block(page, 'Clara Nunes')).toContainText('A confirmar')
  const today = columns(page).filter({ has: page.locator('.agenda-now') })
  await expect(today).toHaveCount(1)
  await expect(today).toHaveAccessibleName(longDay(at('12:00')))

  const days = page.getByRole('navigation', { name: 'Dias da semana' })
  await days.getByRole('link', { name: longDay(at('12:00')) }).click()
  await expect(columns(page)).toHaveCount(1)
  await expect(block(page, 'Clara Nunes').locator('.lf-point')).toHaveCount(2)
  await expect(page).toHaveURL(/ver=dia/)
  await page.reload()
  await expect(view(page, 'Dia')).toHaveAttribute('aria-pressed', 'true')
  await expect(block(page, 'Rita Nova')).toContainText('Paciente novo')

  await view(page, 'Semana').click()
  await page.getByRole('link', { name: 'Próxima semana' }).click()
  await expect(page.getByText('Nenhum atendimento.')).toBeVisible()
  await expect(page.locator('.agenda-now')).toHaveCount(0)
  await page.getByRole('link', { name: 'Hoje', exact: true }).last().click()
  await expect(block(page, 'Clara Nunes')).toBeVisible()

  // direto para uma data distante, sem passar semana por semana
  await page.getByLabel('Ir para a data').fill('2027-06-18')
  await expect(page.getByRole('heading', { name: '14 a 20 de junho de 2027' })).toBeVisible()
  expect(errors).toEqual([])
})

test('horário livre tocado vira agendamento, e termina onde começa o próximo', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  await createPatient(api, 'Vera Dias')
  await book(api, at('15:00'), { patient_id: (await createPatient(api, 'Clara Nunes')).id })
  await page.goto('/agenda?ver=dia')
  await expect(block(page, 'Clara Nunes')).toBeVisible()

  await clickHour(page, columns(page), 14.5)
  const dialog = page.getByRole('dialog', { name: 'Novo agendamento' })
  await expect(dialog.getByLabel('Início')).toHaveValue('14:30')
  await expect(dialog.getByLabel('Fim')).toHaveValue('15:00')
  await dialog.getByLabel('Paciente', { exact: true }).selectOption({ label: 'Vera Dias' })
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(block(page, 'Vera Dias')).toContainText('14:30')
  await expect(page.getByText('2 atendimentos, 2 a confirmar.')).toBeVisible()

  // pelo teclado não há ponto tocado: vale o primeiro horário livre do dia
  await columns(page).getByRole('button', { name: /^Agendar/ }).focus()
  await page.keyboard.press('Enter')
  await expect(dialog.getByLabel('Início')).toHaveValue('10:00')
})

test('confirmação pelo WhatsApp sem citar o procedimento; situação muda e dá para desfazer', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  const clara = await api.post('/patients', { full_name: 'Clara Nunes', phone: '(11) 98888-7777' })
  await book(api, at('11:00'), { patient_id: clara.id, kind: 'Toxina' })
  await page.goto('/agenda?ver=dia')

  const ask = page.getByRole('link', { name: 'WhatsApp: pedir confirmação a Clara Nunes' })
  const link = new URL(await ask.getAttribute('href'))
  expect(link.pathname).toBe('/5511988887777')
  expect(link.searchParams.get('text')).toContain('Olá, Clara!')
  expect(link.searchParams.get('text')).toContain('11:00')
  expect(link.searchParams.get('text')).not.toMatch(/toxina/i)

  await block(page, 'Clara Nunes').getByRole('button').click()
  const dialog = page.getByRole('dialog', { name: 'Agendamento', exact: true })
  await expect(dialog.getByText('A confirmar')).toBeVisible()
  await expect(dialog.getByRole('link', { name: /Pedir confirmação/ })).toBeVisible()
  await dialog.getByRole('button', { name: 'Já confirmou' }).click()
  await expect(block(page, 'Clara Nunes')).toContainText('Confirmado')
  await expect(ask).toHaveCount(0)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(block(page, 'Clara Nunes')).toContainText('A confirmar')

  // cancelar tira da grade, sem apagar
  await block(page, 'Clara Nunes').getByRole('button').click()
  await dialog.getByRole('button', { name: 'Cancelar horário' }).click()
  await expect(block(page, 'Clara Nunes')).toHaveCount(0)
  await expect(page.getByText('Nenhum atendimento.')).toBeVisible()
  await page.getByRole('button', { name: 'Mostrar 1 cancelado' }).click()
  await block(page, 'Clara Nunes').getByRole('button').click()
  await dialog.getByRole('button', { name: 'Reabrir' }).click()
  await expect(block(page, 'Clara Nunes')).toContainText('A confirmar')
})

test('paciente arquivado ou com dados ocultos continua no agendamento ao mudar o horário', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  const gone = await createPatient(api, 'Paula Arquivada')
  const hidden = await createPatient(api, 'Nome Secreto')
  await book(api, at('11:00'), { patient_id: gone.id })
  await book(api, at('12:00'), { patient_id: hidden.id, notes: 'Ligar para a filha' })
  await api.post(`/patients/${gone.id}/archive`)
  await api.post(`/patients/${hidden.id}/anonymize`)
  await page.goto('/agenda?ver=dia')

  const dialog = page.getByRole('dialog', { name: 'Agendamento', exact: true })
  const move = async (name, from, to) => {
    await block(page, name).getByRole('button').click()
    await dialog.getByLabel('Início').fill(from)
    await dialog.getByLabel('Fim').fill(to)
  }
  await move('Paula Arquivada', '16:00', '16:30')
  await expect(dialog.getByLabel('Paciente', { exact: true }).locator('option:checked')).toHaveText('Paula Arquivada')
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(block(page, 'Paula Arquivada')).toContainText('16:00')

  await move('Paciente com dados ocultos', '17:00', '17:30')
  await expect(dialog.getByLabel('Observações')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(block(page, 'Paciente com dados ocultos')).toContainText('17:00')
  await api.post(`/patients/${hidden.id}/reveal`)
  const day = at('12:00').toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
  const rows = await api.get(`/appointments?from=${day}&to=${day}`)
  expect(rows.map((a) => a.notes)).toEqual(['', 'Ligar para a filha']) // salvar com o dado oculto não apaga a observação
})

test('no celular abre no dia, com o agora à vista; a semana vira lista', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const at = await stopClock(page, api)
  await page.clock.setFixedTime(at('18:30'))
  await book(api, at('09:00'), { patient_id: (await createPatient(api, 'Clara Nunes de Albuquerque Sampaio')).id, kind: 'Toxina terço superior' })
  await book(api, at('19:00'), { patient_id: (await createPatient(api, 'Vera Dias')).id })
  await page.goto('/agenda')
  await expect(view(page, 'Dia')).toHaveAttribute('aria-pressed', 'true')
  await expect(columns(page)).toHaveCount(1)
  await expect(page.locator('.agenda-now')).toBeInViewport()
  await expect(page.getByRole('navigation', { name: 'Dias da semana' })).toBeInViewport()
  const narrow = () => page.evaluate(() => document.documentElement.scrollWidth)
  expect(await narrow()).toBeLessThanOrEqual(390)

  await view(page, 'Semana').click()
  await expect(columns(page)).toHaveCount(0)
  const week = page.getByRole('list', { name: 'Semana' })
  await expect(week.locator(':scope > li')).toHaveCount(7)
  await expect(week.getByText('Livre')).toHaveCount(6)
  await expect(block(page, 'Clara Nunes')).toContainText('Falta registrar')
  expect(await narrow()).toBeLessThanOrEqual(390)
  await block(page, 'Vera Dias').getByRole('button').click()
  await expect(page.getByRole('dialog', { name: 'Agendamento', exact: true })).toBeVisible()
  expect(errors).toEqual([])
})
