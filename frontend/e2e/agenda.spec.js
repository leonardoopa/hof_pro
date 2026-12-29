// Agenda: no computador, a semana numa grade de horas; no celular, o dia em lista, com o tempo livre como linha.
import { expect, test } from '@playwright/test'
import { book, collectPageErrors, createPatient, createPlan, holdRequests, signIn, stopClock } from './helpers.js'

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

test('o nome inteiro digitado vale como escolha; pela metade, o aviso diz o que escolher', async ({ page }) => {
  const api = await signIn(page)
  await stopClock(page, api)
  for (const name of ['Clara Nunes', 'Clara Dias']) await createPatient(api, name)
  await page.goto('/agenda')
  await page.getByRole('button', { name: 'Agendar', exact: true }).click()
  const form = newForm(page)
  const who = form.getByRole('combobox', { name: 'Paciente' })
  await who.fill('clara')
  await expect(form.getByRole('listbox', { name: 'Pacientes encontrados' }).getByRole('option')).toHaveCount(3)
  await form.getByRole('button', { name: 'Agendar', exact: true }).click()
  await expect(form.getByRole('alert')).toContainText('Escolha na lista quem é “clara”, ou “Paciente novo”.')
  await expect(who).toHaveValue('clara')
  await who.fill('clara nunes')
  await form.getByRole('button', { name: 'Agendar', exact: true }).click()
  await expect(page.getByText(/^Agendado: Clara Nunes,/)).toBeVisible()
})

test('Enter antes de a lista de pacientes chegar escolhe quando ela chega', async ({ page }) => {
  const api = await signIn(page)
  await createPatient(api, 'Clara Nunes')
  await page.goto('/agenda')
  let arrive
  await page.route('**/api/patients?*', async (route) => {
    await new Promise((done) => (arrive = done))
    await route.continue()
  })
  await page.getByRole('button', { name: 'Agendar', exact: true }).click()
  const form = newForm(page)
  await form.getByRole('combobox', { name: 'Paciente' }).fill('clara')
  await page.keyboard.press('Enter')
  await expect(form.getByText('Carregando seus pacientes…')).toBeVisible()
  arrive()
  await expect(form.getByRole('button', { name: 'Trocar' })).toBeVisible()
  await expect(form.getByText('Clara Nunes')).toBeVisible()
})

test('CPF que ninguém tem não vira o telefone do paciente novo', async ({ page }) => {
  await signIn(page).then((api) => createPatient(api, 'Clara Nunes'))
  await page.goto('/agenda')
  await page.getByRole('button', { name: 'Agendar', exact: true }).click()
  const form = newForm(page)
  const who = form.getByRole('combobox', { name: 'Paciente' })
  await who.fill('529.982.247-25')
  await form.getByRole('option', { name: 'Paciente novo', exact: true }).click()
  await expect(form.getByLabel('Telefone')).toHaveValue('')
  await expect(form.getByLabel('Nome')).toBeFocused()

  await form.getByRole('button', { name: 'Buscar nos cadastrados' }).click()
  await who.fill('(11) 98888-7777')
  await form.getByRole('option', { name: 'Paciente novo: (11) 98888-7777' }).click()
  await expect(form.getByLabel('Telefone')).toHaveValue('(11) 98888-7777')
})

test('se a lista de pacientes não vem, ainda se agenda quem não tem ficha', async ({ page }) => {
  await signIn(page)
  await page.goto('/agenda')
  await page.route('**/api/patients?*', (route) => route.fulfill({ status: 500, json: { detail: 'Falha simulada' } }))
  await page.getByRole('button', { name: 'Agendar', exact: true }).click()
  const form = newForm(page)
  await expect(form.getByRole('alert')).toBeVisible()
  await pick(form, 'Rita Nova', 'Paciente novo: Rita Nova')
  await form.getByRole('button', { name: 'Agendar', exact: true }).click()
  await expect(page.getByText(/^Agendado: Rita Nova,/)).toBeVisible()
})

test('da janela para o formulário o foco vai junto; fechado, volta a quem abriu', async ({ page }) => {
  const api = await signIn(page)
  const at = await stopClock(page, api)
  await book(api, at('11:00'), { patient_id: (await createPatient(api, 'Clara Nunes')).id })
  await page.goto('/agenda?ver=dia')
  const opener = block(page, 'Clara Nunes').getByRole('button')
  await opener.press('Enter')
  await appointment(page, 'Clara Nunes').getByRole('button', { name: 'Mudar horário ou dados' }).press('Enter')
  await expect(editForm(page)).toBeVisible()
  await page.waitForTimeout(100) // o foco volta a quem abriu depois que a janela sai
  expect(await editForm(page).evaluate((el) => el.contains(document.activeElement)), 'foco dentro do formulário').toBe(true)
  await page.keyboard.press('Escape')
  await expect(editForm(page)).toHaveCount(0)
  await expect(opener).toBeFocused()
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
  await expect(dialog.getByRole('link', { name: /Ligar/ })).toHaveAttribute('href', 'tel:+5511988887777')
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
  await expect(form.getByRole('button', { name: 'Trocar' })).toBeVisible()
  await expect(form.getByText(/das 16:00 às 16:30/)).toBeVisible() // o fim acompanha o início
  await form.getByRole('button', { name: 'Salvar' }).click()
  await expect(block(page, 'Paula Arquivada')).toContainText('16:00')

  await move('Paciente com dados ocultos', '17:00')
  await expect(form.getByRole('button', { name: 'Observações' })).toHaveCount(0)
  await expect(form.getByLabel('Observações')).toHaveCount(0)
  await expect(form.getByRole('button', { name: 'Trocar' }), 'a observação guardada iria para outra pessoa').toHaveCount(0)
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

  test('só um horário fica marcado, mesmo onde o botão tocado não recebe o foco (Safari)', async ({ page }) => {
    await page.addInitScript(() => addEventListener('mousedown', (e) => e.preventDefault(), true))
    const api = await signIn(page)
    await stopClock(page, api)
    await page.goto('/agenda?ver=semana')
    const tap = async (column) => {
      const box = await columns(page).nth(column).boundingBox()
      await page.touchscreen.tap(box.x + box.width / 2, box.y + ((9 - 7 + 0.1) / 14) * box.height)
    }
    await tap(1)
    await expect(columns(page).nth(1).getByText('Agendar 09:00')).toBeVisible()
    await tap(4)
    await expect(columns(page).nth(4).getByText('Agendar 09:00')).toBeVisible()
    await expect(columns(page).getByText('Agendar 09:00')).toHaveCount(1)
  })
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true })

  const list = (page) => page.getByRole('list', { name: /^Dia/ })

  /** Arrasta o dedo na horizontal sobre o elemento: dx negativo é para a esquerda. */
  async function swipe(page, target, dx) {
    const box = await target.boundingBox()
    const [x, y] = [box.x + box.width / 2 - dx / 2, box.y + Math.min(box.height / 2, 60)]
    const touch = await page.context().newCDPSession(page)
    const send = (type, points) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    await send('touchStart', [{ x, y }])
    for (const part of [0.3, 0.6, 1]) await send('touchMove', [{ x: x + dx * part, y: y + 4 }])
    await send('touchEnd', [])
  }

  test('o dia é uma lista: atendimentos, a marca do agora e o tempo livre como linha', async ({ page }) => {
    const errors = collectPageErrors(page)
    const api = await signIn(page)
    const at = await stopClock(page, api)
    await page.clock.setFixedTime(at('10:10'))
    await book(api, at('09:00'), { patient_id: (await createPatient(api, 'Clara Nunes de Albuquerque Sampaio')).id, kind: 'Toxina terço superior' })
    await book(api, at('12:00'), { patient_id: (await createPatient(api, 'Vera Dias')).id })
    await page.goto('/agenda')
    await expect(view(page, 'Dia')).toHaveAttribute('aria-pressed', 'true')
    await expect(columns(page)).toHaveCount(0)
    await expect(list(page).locator(':scope > li')).toHaveText([
      /09:00.*Clara Nunes de Albuquerque Sampaio.*Falta registrar/,
      /10:10/,
      /Livre das 10:30 às 12:00/,
      /12:00.*Vera Dias.*A confirmar/,
      /Livre das 12:30 às 20:00/,
    ])
    await expect(list(page).getByText('Livre das 12:30 às 20:00')).toBeInViewport() // o dia inteiro cabe na tela
    await noSideScroll(page)

    // a linha livre abre o formulário naquele trecho
    await list(page).getByRole('button', { name: /Livre das 12:30/ }).click()
    await expect(newForm(page).getByLabel('Início')).toHaveValue('12:30')
    await expect(newForm(page).getByRole('button', { name: 'Agendar', exact: true })).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Escape')

    // o que passou se registra na própria linha
    await list(page).getByRole('button', { name: 'Clara Nunes de Albuquerque Sampaio compareceu' }).click()
    await expect(block(page, 'Clara Nunes')).toContainText('Realizado')
    const undo = page.getByRole('button', { name: 'Desfazer' })
    // Com o aviso ainda subindo, a conta em frações de pixel devolve 43,99997.
    await undo.evaluate((el) => Promise.all(el.closest('.toast').getAnimations().map((a) => a.finished)))
    expect((await undo.boundingBox()).height).toBeGreaterThanOrEqual(44)
    await undo.click()
    await expect(block(page, 'Clara Nunes')).toContainText('Falta registrar')
    expect(errors).toEqual([])
  })

  test('registrar ou desfazer com outra semana já na tela não a deixa em “Carregando…”', async ({ page }) => {
    const api = await signIn(page)
    const at = await stopClock(page, api)
    await book(api, at('09:00'), { patient_id: (await createPatient(api, 'Clara Nunes')).id })
    await book(api, at('09:00', 7), { patient_id: (await createPatient(api, 'Vera Dias')).id })
    await page.goto('/agenda')
    /** Faz `act` e espera a agenda ser relida e desenhada. */
    const reread = async (act) => {
      const read = page.waitForResponse(/\/api\/appointments\?/)
      await act()
      await (await read).finished()
      await page.waitForTimeout(100)
    }
    const setStatus = await holdRequests(page, 'POST', '**/api/appointments/*/status')
    await list(page).getByRole('button', { name: 'Clara Nunes compareceu' }).click()
    await page.getByRole('link', { name: 'Próxima semana' }).click()
    await expect(block(page, 'Vera Dias')).toBeVisible()
    await reread(async () => setStatus.release())
    expect(await block(page, 'Vera Dias').count(), 'depois de registrar').toBe(1)
    await reread(() => page.getByRole('button', { name: 'Desfazer' }).click())
    expect(await block(page, 'Vera Dias').count(), 'depois de desfazer').toBe(1)
    await page.getByRole('link', { name: 'Semana anterior' }).click()
    await expect(block(page, 'Clara Nunes')).toContainText('Falta registrar')
  })

  test('dia cheio: abre com o agora à vista, e o dia seguinte começa do alto', async ({ page }) => {
    const api = await signIn(page)
    const at = await stopClock(page, api)
    const { id: patient_id } = await createPatient(api, 'Clara Nunes')
    for (const days of [0, 1]) {
      for (let half = 0; half < 20; half++) await book(api, new Date(+at('08:00', days) + half * 1_800_000), { patient_id })
    }
    await page.clock.setFixedTime(at('17:40'))
    await page.goto('/agenda')
    const now = page.locator('.queue-now')
    await expect(now).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(300)
    await swipe(page, now, -180)
    await expect(page.getByRole('list', { name: `Dia: ${longDay(at('12:00', 1))}` })).toBeVisible()
    await expect(list(page).getByRole('listitem').first()).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeInViewport()
  })

  test('"Agendar" fica no polegar e, salvo em outro dia, a agenda vai até ele', async ({ page }) => {
    const api = await signIn(page)
    const at = await stopClock(page, api)
    await createPatient(api, 'Vera Dias')
    await page.goto('/agenda')
    const add = page.getByRole('button', { name: 'Agendar', exact: true })
    const [button, bar] = [await add.boundingBox(), await page.getByRole('navigation', { name: 'Principal' }).boundingBox()]
    expect(button.height).toBeGreaterThanOrEqual(48)
    expect(bar.y - (button.y + button.height)).toBeGreaterThanOrEqual(8)
    expect(button.y).toBeGreaterThan(664 / 2)

    await add.click()
    const form = newForm(page)
    await pick(form, 'dias', /Vera Dias/)
    await form.getByLabel('Dia').fill(at('12:00', 9).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }))
    await form.getByLabel('Início').fill('15:00')
    await form.getByRole('button', { name: 'Agendar', exact: true }).click()
    await expect(block(page, 'Vera Dias')).toContainText('15:00')
    await expect(page.getByRole('list', { name: `Dia: ${longDay(at('12:00', 9))}` })).toBeVisible()
  })

  test('passar o dedo na lista troca o dia; na faixa, a semana; os botões fazem o mesmo', async ({ page }) => {
    const api = await signIn(page)
    const at = await stopClock(page, api)
    const day = (n) => page.getByRole('list', { name: `Dia: ${longDay(at('12:00', n))}` })
    await page.goto('/agenda')
    // Ao chegar, a lista encolhe, e o dedo já posto cairia fora dela. Aos domingos o dia seguinte também espera: é outra semana.
    const ready = (n) => expect(day(n)).toHaveAttribute('aria-busy', 'false')
    await ready(0)
    await swipe(page, day(0), -180)
    await ready(1)
    await swipe(page, day(1), 180)
    await expect(day(0)).toBeVisible()

    const strip = page.getByRole('navigation', { name: 'Dias da semana' })
    await swipe(page, strip, -180)
    await expect(day(7)).toBeVisible()
    await page.getByRole('link', { name: 'Semana anterior' }).click()
    await expect(day(0)).toBeVisible()
    await page.getByRole('link', { name: 'Próxima semana' }).click()
    await expect(day(7)).toBeVisible()
    await page.getByLabel('Ir para a data').fill('2027-06-18')
    await expect(page.getByRole('list', { name: 'Dia: sexta-feira, 18 de junho de 2027' })).toBeVisible()
    await page.getByRole('link', { name: 'Hoje', exact: true }).first().click()
    await expect(day(0)).toBeVisible()
  })

  test('um dia que passou não oferece horário; a semana vira lista e leva ao dia', async ({ page }) => {
    const api = await signIn(page)
    const at = await stopClock(page, api)
    await book(api, at('09:00'), { patient_id: (await createPatient(api, 'Clara Nunes')).id })
    await page.goto(`/agenda?ver=dia&dia=${at('12:00', -7).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })}`)
    await expect(list(page).getByText('Nenhum atendimento neste dia.')).toBeVisible()
    await expect(list(page).getByText(/^Livre/)).toHaveCount(0)

    await page.getByRole('link', { name: 'Hoje', exact: true }).first().click()
    await view(page, 'Semana').click()
    const week = page.getByRole('list', { name: 'Semana' })
    await expect(week.locator(':scope > li')).toHaveCount(7)
    await expect(week.getByText('Livre')).toHaveCount(6)
    await expect(block(page, 'Clara Nunes')).toContainText('Falta registrar')
    await noSideScroll(page)
    await block(page, 'Clara Nunes').getByRole('button', { name: /Clara Nunes/ }).first().click()
    const dialog = appointment(page, 'Clara Nunes')
    await expect(dialog.getByRole('button', { name: 'Compareceu' })).toBeInViewport({ ratio: 1 })
    await dialog.getByRole('button', { name: 'Fechar' }).click()
    await expect(dialog).toHaveCount(0)
    await week.getByRole('link', { name: new RegExp(longDay(at('12:00'))) }).click()
    await expect(list(page)).toBeVisible()
  })
})
