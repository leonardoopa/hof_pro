import { expect, test } from '@playwright/test'
import { collectPageErrors, createPatient, signIn } from './helpers.js'

const isoIn = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)

/** Paciente com uma aplicação real de preenchedor (lote com baixa) e um lote de hialuronidase no estoque. */
async function patientWithApplication(page) {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Paciente Segurança')
  const filler = await api.post('/inventory/products', {
    brand: 'Galderma', name: 'Restylane', kind: 'preenchedor', unit: 'ml', lot: { number: 'F-77', expires_on: isoIn(200), quantity: 5 },
  })
  await api.post('/inventory/products', {
    brand: 'Genérico', name: 'Hialuronidase', kind: 'outro', unit: 'U', lot: { number: 'HY-1', expires_on: isoIn(200), quantity: 1500 },
  })
  await api.post('/inventory/products', {
    brand: 'Allergan', name: 'Botox', kind: 'toxina', unit: 'U', lot: { number: 'BT-1', expires_on: isoIn(200), quantity: 100 },
  })
  const lots = await api.get('/inventory/lots?available=true')
  const fillerLot = lots.find((l) => l.product_id === filler.id)
  const plan = await api.post(`/patients/${patient.id}/plans`, {
    points: [{ region: 'nariz', point_key: 'dorso', treatment: 'preenchimento', x: 0.5, y: 0.5, amount: 0.3, lot_id: fillerLot.id }],
  })
  return { api, patient, plan, fillerLot }
}

test('plano com aviso: a checagem antes de aplicar mostra termo e zona de risco, sem bloquear', async ({ page }) => {
  const errors = collectPageErrors(page)
  const { patient } = await patientWithApplication(page)
  await page.goto(`/pacientes/${patient.id}/planejamento`)
  await page.getByRole('button', { name: 'Marcar como aplicado' }).click()
  const dialog = page.getByRole('dialog', { name: 'Marcar como aplicado' })
  const warnings = dialog.getByRole('list', { name: 'Avisos antes de aplicar' })
  await expect(warnings).toContainText('Termo de consentimento não assinado')
  await expect(warnings).toContainText('zona de maior risco vascular (Nariz)')
  await dialog.getByRole('button', { name: 'Marcar como aplicado' }).click()
  await expect(page.getByText(/^Aplicado em/)).toBeVisible()
  expect(errors).toEqual([])
})

test('oclusão vascular: protocolo com cronômetro, sinal visual vira emergência, registro liga ponto, lote e baixa a hialuronidase', async ({ page }) => {
  const errors = collectPageErrors(page)
  const { api, patient, plan, fillerLot } = await patientWithApplication(page)
  await api.post(`/plans/${plan.id}/apply`)

  await page.goto(`/pacientes/${patient.id}/intercorrencias`)
  await expect(page.getByRole('heading', { name: 'Nenhuma intercorrência registrada' })).toBeVisible()
  await page.getByRole('button', { name: 'Suspeita de oclusão vascular' }).click()
  const dialog = page.getByRole('dialog', { name: 'Protocolo de oclusão vascular' })
  await expect(dialog.getByText(/Protocolo iniciado às/)).toBeVisible()
  await expect(dialog).not.toContainText(/\d+\s*U de hialuronidase/) // passos sem dose

  await dialog.getByLabel('Palidez / branqueamento').check()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await dialog.getByLabel('Alteração visual').check()
  await expect(dialog.getByRole('alert')).toContainText('emergência')

  await dialog.getByLabel('Aplicação relacionada (opcional)').selectOption({ index: 1 })
  await dialog.getByLabel('Descrição').fill('Branqueamento no dorso nasal logo após a injeção.')
  const hyLot = (await api.get('/inventory/lots?available=true')).find((l) => l.number === 'HY-1')
  const hyaluronidase = dialog.getByLabel('Hialuronidase usada (lote)')
  await expect(hyaluronidase.getByRole('option'), 'toxina também é contada em U e não entra aqui').toHaveText(['Não usada', /^Genérico Hialuronidase, lote HY-1/])
  await hyaluronidase.selectOption(String(hyLot.id))
  await dialog.getByLabel('Quantidade de hialuronidase usada').fill('300')
  await dialog.getByRole('button', { name: 'Registrar intercorrência' }).click()

  await expect(page.getByRole('status')).toHaveText('Intercorrência registrada')
  const card = page.locator('.event-card')
  await expect(card).toHaveCount(1)
  await expect(card).toContainText('Suspeita de oclusão vascular')
  await expect(card).toContainText('Começou hoje, às')
  await expect(card).toContainText('Nariz, Dorso')
  await expect(card).toContainText('lote F-77')
  await expect(card).toContainText('Alteração visual')
  await expect(card).toContainText('300 U, Genérico Hialuronidase, lote HY-1')

  const hy = (await api.get('/inventory/lots?available=true')).find((l) => l.id === hyLot.id)
  expect(hy.balance).toBe(1200)

  await card.getByLabel('Desfecho').selectOption('resolvido')
  await expect(card.getByLabel('Desfecho')).toHaveValue('resolvido')

  // Recall: o lote aplicado mostra quem o recebeu.
  await page.goto('/estoque')
  await page.getByRole('button', { name: `Pacientes do lote ${fillerLot.number}` }).click()
  const recall = page.getByRole('dialog', { name: `Pacientes do lote ${fillerLot.number}` })
  await expect(recall).toContainText('Paciente Segurança')
  await expect(recall).toContainText('Nariz')
  expect(errors).toEqual([])
})

test('fechar a janela do protocolo não para o cronômetro nem perde os sinais, e encerrar é uma escolha', async ({ page }) => {
  const errors = collectPageErrors(page)
  await page.clock.install()
  const { patient } = await patientWithApplication(page)
  await page.goto(`/pacientes/${patient.id}/intercorrencias`)
  const alarm = page.getByRole('button', { name: 'Suspeita de oclusão vascular' })
  const dialog = page.getByRole('dialog', { name: 'Protocolo de oclusão vascular' })
  await alarm.click()
  await dialog.getByLabel('Livedo reticular').check()
  await dialog.getByLabel('Conduta').fill('Hialuronidase no dorso.')
  await page.clock.runFor('01:10')

  // Esc por engano, no meio da emergência.
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  const running = page.getByRole('button', { name: 'Protocolo em andamento' })
  await expect(running).toBeFocused()
  await expect(running.locator('.figure')).toHaveText(/^01:1\d$/)

  // Trocar de etapa para olhar o plano ou a anamnese também não perde nada.
  const steps = page.getByRole('navigation', { name: 'Etapas do atendimento' })
  await steps.getByRole('link', { name: 'Anamnese' }).click()
  await expect(page.getByRole('heading', { name: 'Saúde' })).toBeVisible()
  await page.clock.runFor('00:30')
  await steps.getByRole('link', { name: 'Intercorrências' }).click()
  await expect(running.locator('.figure')).toHaveText(/^01:4\d$/)
  await running.click()
  await expect(dialog.getByRole('timer')).toHaveText(/^01:4\d$/)
  await expect(dialog.getByLabel('Livedo reticular')).toBeChecked()
  await expect(dialog.getByLabel('Conduta')).toHaveValue('Hialuronidase no dorso.')
  await dialog.getByRole('button', { name: 'Fechar' }).click()

  // Encerrar sem registrar joga fora o que foi marcado: pergunta antes.
  await page.getByRole('button', { name: 'Encerrar sem registrar' }).click()
  const confirm = page.getByRole('dialog', { name: 'Encerrar o protocolo' })
  await confirm.getByRole('button', { name: 'Encerrar sem registrar' }).click()
  await expect(running).toHaveCount(0)
  await alarm.click()
  await expect(dialog.getByRole('timer')).toHaveText(/^00:0\d$/)
  await expect(dialog.getByLabel('Livedo reticular')).not.toBeChecked()

  // Aberto por engano, sem nada marcado: encerra direto.
  await dialog.getByRole('button', { name: 'Fechar' }).click()
  await page.getByRole('button', { name: 'Encerrar sem registrar' }).click()
  await expect(alarm).toBeVisible()
  await expect(running).toHaveCount(0)
  expect(errors).toEqual([])
})

test('recarregar a página no meio da emergência não para o cronômetro nem perde o que foi marcado; sair apaga', async ({ page }) => {
  await page.clock.install()
  const { patient } = await patientWithApplication(page)
  await page.goto(`/pacientes/${patient.id}/intercorrencias`)
  const dialog = page.getByRole('dialog', { name: 'Protocolo de oclusão vascular' })
  await page.getByRole('button', { name: 'Suspeita de oclusão vascular' }).click()
  await dialog.getByLabel('Livedo reticular').check()
  await dialog.getByLabel('Conduta').fill('Hialuronidase no dorso.')
  await page.clock.runFor('01:10')

  // o celular descarta a aba durante uma ligação e a recarrega na volta
  await page.reload()
  const running = page.getByRole('button', { name: 'Protocolo em andamento' })
  await expect(running.locator('.figure')).toHaveText(/^01:1\d$/)
  await running.click()
  await expect(dialog.getByLabel('Livedo reticular')).toBeChecked()
  await expect(dialog.getByLabel('Conduta')).toHaveValue('Hialuronidase no dorso.')
  await dialog.getByRole('button', { name: 'Fechar' }).click()

  await page.getByRole('button', { name: 'Sair' }).click()
  await expect(page).toHaveURL(/\/entrar$/)
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('Hialuronidase')
})

/** Intercorrência pela API, começada há `days` dias. */
const addEvent = (api, patient, days, body) =>
  api.post(`/patients/${patient.id}/adverse-events`, { onset_at: new Date(Date.now() - days * 86_400_000).toISOString(), ...body })

test('em aberto vem antes de resolvida, e o rosto mostra a região só quando ela existe', async ({ page }) => {
  const errors = collectPageErrors(page)
  const { api, patient, plan } = await patientWithApplication(page)
  await api.post(`/plans/${plan.id}/apply`)
  const [application] = (await api.get(`/patients/${patient.id}/traceability`)).rows
  await addEvent(api, patient, 6, { kind: 'nodulo', severity: 'moderada', application_id: application.id, conduct: 'Massagem no local.' })
  const bruise = await addEvent(api, patient, 1, { kind: 'hematoma', severity: 'leve' })
  await api.patch(`/adverse-events/${bruise.id}`, { outcome: 'resolvido' })

  await page.goto(`/pacientes/${patient.id}/intercorrencias`)
  await expect(page.getByRole('heading', { name: '2 intercorrências registradas, 1 em acompanhamento.' })).toBeVisible()
  const cards = page.locator('.event-card')
  await expect(cards.getByRole('heading')).toHaveText(['Nódulo / granuloma', 'Hematoma'])
  const [open, closed] = [cards.first(), cards.last()]
  await expect(open).toContainText('Começou há 6 dias, em')
  await expect(open.locator('.event-state')).toHaveText(/Gravidade moderada\s*Em acompanhamento/)
  await expect(closed.locator('.event-state')).toHaveText(/Gravidade leve\s*Resolvido/)
  await expect(open).toContainText('Galderma Restylane, lote F-77, validade')
  await expect(open.getByRole('img', { name: 'Rosto com a região marcada: Nariz, Dorso' })).toBeVisible()
  await expect(closed.getByRole('img')).toHaveCount(0)
  await expect(page.locator('.safety')).not.toContainText('·')

  // Mudar o desfecho muda a palavra na hora e não tira a linha de debaixo do dedo.
  await open.getByLabel('Desfecho').selectOption('sequela')
  await expect(open.locator('.event-state')).toContainText('Resolvido com sequela')
  await expect(page.getByRole('heading', { name: '2 intercorrências registradas, nenhuma em acompanhamento.' })).toBeVisible()
  await expect(cards.getByRole('heading')).toHaveText(['Nódulo / granuloma', 'Hematoma'])
  expect(errors).toEqual([])
})

test('notificação à Anvisa: copia o resumo e guarda a data e o número', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const api = await signIn(page)
  const patient = await createPatient(api, 'Paciente Segurança')
  await addEvent(api, patient, 2, { kind: 'edema', severity: 'leve' })
  await page.goto(`/pacientes/${patient.id}/intercorrencias`)
  const card = page.locator('.event-card')
  await card.getByText('Notificação à Anvisa: não registrada').click()
  await card.getByRole('button', { name: 'Copiar resumo para o Notivisa' }).click()
  await expect(page.getByRole('status')).toContainText('Resumo copiado')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Edema persistente')
  // com os dois campos vazios não há o que salvar: o aviso "Notificação salva" ficaria ao lado de "não registrada"
  const save = card.getByRole('button', { name: 'Salvar notificação' })
  await expect(save).toBeDisabled()
  await card.getByLabel('Notificado à Anvisa em').fill('2026-12-22')
  await card.getByLabel('Nº da notificação').fill('2026.123')
  await save.click()
  await expect(page.getByRole('status')).toContainText('Notificação salva')
  await expect(card).toContainText('Notificação à Anvisa: feita em 22/12/2026, protocolo 2026.123')
  await expect(save).toBeDisabled()
  await page.reload()
  await expect(card).toContainText('Notificação à Anvisa: feita em 22/12/2026, protocolo 2026.123')
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('o aviso de oclusão é a primeira coisa da etapa: na tela sem rolar e do tamanho do polegar', async ({ page }) => {
    const api = await signIn(page)
    const patient = await createPatient(api, 'Maria Aparecida de Albuquerque Vasconcelos')
    await page.goto(`/pacientes/${patient.id}/intercorrencias`)
    const alarm = page.getByRole('button', { name: 'Suspeita de oclusão vascular' })
    await expect(alarm).toContainText('Abre o passo a passo e liga o cronômetro')
    await expect(alarm).toBeInViewport({ ratio: 1 })
    const box = await alarm.boundingBox()
    expect(box.width).toBeGreaterThan(340)
    expect(box.height).toBeGreaterThanOrEqual(96)
    const quiet = await page.getByRole('button', { name: 'Registrar intercorrência' }).boundingBox()
    expect(quiet.y).toBeGreaterThanOrEqual(box.y + box.height + 8)
    await expect(page.locator('.empty-state')).toContainText('sempre aqui em cima')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })

  test('protocolo: o cronômetro não sai da tela, e o sinal de emergência troca o alto na hora', async ({ page }) => {
    const api = await signIn(page)
    const patient = await createPatient(api)
    await page.goto(`/pacientes/${patient.id}/intercorrencias`)
    await page.getByRole('button', { name: 'Suspeita de oclusão vascular' }).click()
    const dialog = page.getByRole('dialog', { name: 'Protocolo de oclusão vascular' })
    const timer = dialog.getByRole('timer')
    await expect(timer).toHaveText(/^00:0\d$/)
    await expect(dialog.getByRole('listitem')).toHaveCount(6)
    await expect(dialog.getByRole('listitem').first()).toHaveText(/^1\s*Pare a injeção na hora\.$/)

    // Cada um dos três sinais de emergência troca o aviso, com o cronômetro ainda à vista e sem mexer no que está sob o dedo.
    for (const name of ['Alteração visual', 'Dor ocular', 'Alteração neurológica']) {
      const sign = dialog.locator('.sign').filter({ hasText: name })
      await sign.scrollIntoViewIfNeeded()
      const before = await sign.boundingBox()
      expect(before.height).toBeGreaterThanOrEqual(52)
      await sign.tap()
      await expect(dialog.getByRole('alert')).toContainText('Encaminhe agora para oftalmologia ou pronto-socorro')
      await expect(dialog.getByRole('alert')).toBeInViewport({ ratio: 1 })
      await expect(timer).toBeInViewport({ ratio: 1 })
      expect(Math.abs((await sign.boundingBox()).y - before.y)).toBeLessThanOrEqual(1)
      await sign.tap()
      await expect(dialog.getByRole('alert')).toHaveCount(0)
    }
    await dialog.getByRole('button', { name: 'Registrar intercorrência' }).scrollIntoViewIfNeeded()
    await expect(timer).toBeInViewport({ ratio: 1 })
    expect(await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0)
  })
})
