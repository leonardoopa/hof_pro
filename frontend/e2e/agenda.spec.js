// Agenda: no computador, a semana numa grade de horas; no celular, o dia em lista, com o tempo livre como linha.
import { expect, test } from '@playwright/test'
import { book, collectPageErrors, createPatient, createPlan, signIn, stopClock } from './helpers.js'

test.use({ timezoneId: 'America/Sao_Paulo' })

const view = (page, name) => page.getByRole('group', { name: 'Visão' }).getByRole('button', { name })
const columns = (page) => page.locator('.agenda-day')
const block = (page, name) => page.locator('.agenda-appt').filter({ hasText: name })
const longDay = (date) => date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

const appointment = (page, name) => page.getByRole('dialog', { name, exact: true })
const newForm = (page) => page.getByRole('dialog', { name: 'Novo agendamento' })
const editForm = (page) => page.getByRole('dialog', { name: 'Mudar agendamento' })
const noSideScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

/** Escolhe o paciente pela busca do formulário. */
async function pick(form, typed, name) {
  await form.getByRole('combobox', { name: 'Paciente' }).fill(typed)
  await form.getByRole('option', { name }).click()
}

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
  const form = newForm(page)
  await expect(form.getByLabel('Início')).toHaveValue('14:30')
  await expect(form.getByLabel('Duração').locator('option:checked')).toHaveText('30\u00a0min')
  await pick(form, 'vera', /Vera Dias/)
  await form.getByRole('button', { name: 'Agendar', exact: true }).click()
  await expect(block(page, 'Vera Dias')).toContainText('14:30')
  await expect(page.getByText(`Agendado: Vera Dias, ${longDay(at('14:30'))}, às 14:30`)).toBeVisible()
  await expect(page.getByText('2 atendimentos, 2 a confirmar.')).toBeVisible()

  // pelo teclado não há ponto tocado: vale o primeiro horário livre do dia
  await columns(page).getByRole('button', { name: /^Agendar/ }).focus()
  await page.keyboard.press('Enter')
  await expect(form.getByLabel('Início')).toHaveValue('10:00')
})

test('o formulário mostra o que está livre, avisa do conflito e leva o fim junto com o início', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const at = await stopClock(page, api)
  await book(api, at('11:00'), { patient_id: (await createPatient(api, 'Clara Nunes')).id })
  await page.goto('/agenda')
  await page.getByRole('button', { name: 'Agendar', exact: true }).click()
  const form = newForm(page)
  await expect(form.getByLabel('Início')).toHaveValue('10:00')

  const free = form.getByRole('group', { name: 'Horários livres' })
  await expect(free.getByRole('button').first()).toHaveText('10:00')
  await expect(free.getByRole('button', { name: '11:00' })).toHaveCount(0)
  await form.getByLabel('Duração').selectOption({ label: '1\u00a0h\u00a030' })
  await expect(free.getByRole('button', { name: '10:00' })).toHaveCount(0) // não cabe mais antes das 11h
  await expect(form.getByText('Das 10:00 às 11:30 já tem Clara Nunes.')).toBeVisible()
  await free.getByRole('button', { name: '13:00' }).click()
  await expect(form.getByLabel('Início')).toHaveValue('13:00')
  await expect(form.getByText(/já tem/)).toHaveCount(0)
  await expect(form.getByText(/das 13:00 às 14:30/)).toBeVisible()

  // quem não está na lista entra com o nome digitado
  await form.getByRole('combobox', { name: 'Paciente' }).fill('Rita Nova')
  await form.getByRole('option', { name: 'Paciente novo: Rita Nova' }).click()
  await expect(form.getByLabel('Nome')).toHaveValue('Rita Nova')
  await form.getByLabel('Telefone').fill('(11) 97777-0000')
  await form.getByRole('button', { name: 'Avaliação' }).click()
  await expect(form.getByLabel('Procedimento')).toHaveValue('Avaliação')
  const amanha = at('12:00', 1).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
  await form.getByLabel('Dia').fill(amanha)
  await form.getByRole('button', { name: 'Agendar', exact: true }).click()
  await expect(form).toHaveCount(0)
  const [made] = await api.get(`/appointments?from=${amanha}&to=${amanha}`)
  expect(made).toMatchObject({ lead_name: 'Rita Nova', lead_phone: '(11) 97777-0000', kind: 'Avaliação', patient_id: null })
  expect([made.starts_at, made.ends_at].map((d) => +new Date(d))).toEqual([+at('13:00', 1), +at('14:30', 1)])
  expect(errors).toEqual([])
})

test('sem paciente escolhido o formulário diz o que falta e não perde o resto', async ({ page }) => {
  await signIn(page)
  await page.goto('/agenda')
  await page.getByRole('button', { name: 'Agendar', exact: true }).click()
  const form = newForm(page)
  await form.getByLabel('Procedimento').fill('Retorno')
  await form.getByRole('button', { name: 'Agendar', exact: true }).click()
  await expect(form.getByRole('alert')).toContainText('Escolha o paciente')
  await expect(form.getByLabel('Procedimento')).toHaveValue('Retorno')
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

  // tocar mostra quem é e o que dá para fazer; o formulário só abre quando se pede
  await block(page, 'Clara Nunes').getByRole('button').click()
  const dialog = appointment(page, 'Clara Nunes')
  await expect(dialog.getByText('A confirmar')).toBeVisible()
  await expect(dialog).toContainText(new RegExp(`${longDay(at('11:00'))}, das 11:00 às 11:30`, 'i'))
  await expect(dialog.getByRole('textbox')).toHaveCount(0)
  await expect(dialog.getByRole('link', { name: 'Abrir ficha' })).toHaveAttribute('href', `/pacientes/${clara.id}`)
  await expect(dialog.getByRole('link', { name: /Ligar/ })).toHaveAttribute('href', 'tel:11988887777')
  await expect(dialog.getByRole('link', { name: 'Pedir confirmação' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Compareceu' })).toHaveCount(0) // ainda não começou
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

  const form = editForm(page)
  const move = async (name, from) => {
    await block(page, name).getByRole('button').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mudar horário ou dados' }).click()
    await form.getByLabel('Início').fill(from)
  }
  await move('Paula Arquivada', '16:00')
  await expect(form.getByText('Paula Arquivada')).toBeVisible()
  await expect(form.getByText(/das 16:00 às 16:30/)).toBeVisible() // o fim acompanha o início
  await form.getByRole('button', { name: 'Salvar' }).click()
  await expect(block(page, 'Paula Arquivada')).toContainText('16:00')

  await move('Paciente com dados ocultos', '17:00')
  await expect(form.getByRole('button', { name: 'Observações' })).toHaveCount(0)
  await expect(form.getByLabel('Observações')).toHaveCount(0)
  await form.getByRole('button', { name: 'Salvar' }).click()
  await expect(block(page, 'Paciente com dados ocultos')).toContainText('17:00')
  await api.post(`/patients/${hidden.id}/reveal`)
  const day = at('12:00').toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
  const rows = await api.get(`/appointments?from=${day}&to=${day}`)
  expect(rows.map((a) => a.notes)).toEqual(['', 'Ligar para a filha']) // salvar com o dado oculto não apaga a observação
})

test.describe('tela de toque larga', () => {
  test.use({ viewport: { width: 1024, height: 768 }, hasTouch: true })

  test('na grade, o primeiro toque só marca o horário; o segundo abre o formulário', async ({ page }) => {
    const api = await signIn(page)
    await stopClock(page, api)
    await page.goto('/agenda?ver=dia')
    const box = await columns(page).boundingBox()
    const tap = (hour) => page.touchscreen.tap(box.x + box.width / 2, box.y + ((hour - 7 + 0.1) / 14) * box.height)
    await tap(9)
    await expect(columns(page).getByText('Agendar 09:00')).toBeVisible()
    await expect(newForm(page)).toHaveCount(0)
    await tap(10.5) // outro ponto: só muda a marca
    await expect(columns(page).getByText('Agendar 10:30')).toBeVisible()
    await expect(newForm(page)).toHaveCount(0)
    await tap(10.5)
    await expect(newForm(page).getByLabel('Início')).toHaveValue('10:30')
  })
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
