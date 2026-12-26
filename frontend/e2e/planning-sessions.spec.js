import { expect, test } from '@playwright/test'
import { collectPageErrors, createPatient, saveAnamnesis, signIn } from './helpers.js'

const planningUrl = (patient) => `/pacientes/${patient.id}/planejamento`
const sessionsButton = (page) => page.getByRole('button', { name: /^Sessões anteriores/ })
const panel = (page) => page.getByRole('region', { name: 'Sessões anteriores' })
const saveButton = (page) => page.getByRole('button', { name: 'Salvar plano' })
const underneath = (page) => page.getByRole('button', { name: 'Ver por baixo', exact: true })
const today = () => new Date().toLocaleDateString('pt-BR')

const TESTA = { region: 'testa', treatment: 'botox', x: 0.5, y: 0.25, amount: 4, technique: 'microgotas', depth: 'intramuscular' }
const MALAR = { region: 'malar', treatment: 'preenchimento', x: 0.3, y: 0.55, amount: 0.5 }

/** Uma sessão de toxina já aplicada, com lote, e depois o plano que a tela abre. */
async function twoSessions(page, { secondApplied = false } = {}) {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  const product = await api.post('/inventory/products', { brand: 'Marca E2E', name: 'Toxina', kind: 'toxina', unit: 'U' })
  const lot = await api.post('/inventory/lots', { product_id: product.id, number: 'L-1', expires_on: '2099-12-31', quantity: 100 })
  const first = await api.post(`/patients/${patient.id}/plans`, {
    title: 'Terço superior', points: [{ ...TESTA, lot_id: lot.id }, { ...TESTA, x: 0.4, amount: 2, lot_id: lot.id }],
  })
  await api.post(`/plans/${first.id}/apply`)
  const second = await api.post(`/patients/${patient.id}/plans`, { points: [MALAR] })
  if (secondApplied) await api.post(`/plans/${second.id}/apply`)
  await page.goto(planningUrl(patient))
  await expect(page.locator('.hotspot.filled')).toHaveCount(1)
  return { errors, api, patient, first, second }
}

test('usar os pontos de uma sessão começa um plano com os mesmos pontos e técnica, sem lote', async ({ page }) => {
  const { errors, api, patient } = await twoSessions(page, { secondApplied: true })

  await sessionsButton(page).click()
  const session = panel(page).getByRole('listitem')
  await expect(session).toHaveCount(1)
  await expect(session).toContainText(today())
  await expect(session).toContainText('Aplicada')
  await expect(session).toContainText('Botox 6 U')
  await expect(session).toContainText('Terço superior')
  await session.getByRole('button', { name: 'Usar estes pontos' }).click()

  await expect(panel(page)).toHaveCount(0)
  await expect(page.getByText('Alterações não salvas')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Testa: 6 U/ })).toBeVisible()
  await saveButton(page).click()
  await expect(page.getByText('Plano salvo')).toBeVisible()

  const plans = await api.get(`/patients/${patient.id}/plans`)
  expect(plans).toHaveLength(3)
  const draft = await api.get(`/plans/${plans[0].id}`)
  expect(draft.applied_at).toBeNull()
  expect(draft.points.map(({ region, x, y, amount, technique, depth, lot_id }) => ({ region, x, y, amount, technique, depth, lot_id }))).toEqual([
    { region: 'testa', x: 0.5, y: 0.25, amount: 4, technique: 'microgotas', depth: 'intramuscular', lot_id: null },
    { region: 'testa', x: 0.4, y: 0.25, amount: 2, technique: 'microgotas', depth: 'intramuscular', lot_id: null },
  ])
  expect(errors).toEqual([])
})

test('com um rascunho que já tem pontos, pergunta antes de trocar e continua no mesmo plano', async ({ page }) => {
  const { errors, api, patient, second } = await twoSessions(page)

  await sessionsButton(page).click()
  await panel(page).getByRole('button', { name: 'Usar estes pontos' }).click()
  const question = page.getByRole('dialog', { name: 'Trocar os pontos do plano aberto?' })
  await question.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByRole('button', { name: /^Malar/ })).toBeVisible()
  await expect(page.getByText('Alterações não salvas')).toHaveCount(0)

  await panel(page).getByRole('button', { name: 'Usar estes pontos' }).click()
  await question.getByRole('button', { name: 'Trocar pontos' }).click()
  await expect(page.getByRole('button', { name: /^Testa: 6 U/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Malar/ })).toHaveCount(0)
  await saveButton(page).click()
  await expect(page.getByText('Plano salvo')).toBeVisible()

  expect(await api.get(`/patients/${patient.id}/plans`)).toHaveLength(2)
  expect((await api.get(`/plans/${second.id}`)).points.map((p) => p.region)).toEqual(['testa', 'testa'])
  expect(errors).toEqual([])
})

test('"Ver por baixo" mostra a sessão sob os pontos de agora, sem atrapalhar o toque, e desliga', async ({ page }) => {
  const { errors } = await twoSessions(page)
  const marks = page.locator('.past-mark')
  await expect(marks).toHaveCount(0)

  await sessionsButton(page).click()
  await underneath(page).click()
  await expect(underneath(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(marks).toHaveCount(2)
  await expect(page.getByText(`Por baixo: sessão de ${today()}`)).toBeVisible()
  await expect(page.locator('.hotspot.filled'), 'os pontos do plano continuam').toHaveCount(1)

  // Na região ampliada a dose de antes aparece, e o toque em cima dela cria o ponto novo.
  await page.getByLabel('Ir para região').selectOption({ label: 'Testa' })
  await expect(page.locator('.stage-toolbar strong')).toHaveText('Testa')
  await expect(marks.first()).toHaveText('4')
  await page.waitForTimeout(700) // zoom e rolagem terminam
  const box = await marks.first().boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator('.pt')).toHaveCount(1)

  await page.getByRole('button', { name: 'Parar de ver por baixo' }).click()
  await expect(marks).toHaveCount(0)
  await expect(page.getByText('Por baixo:')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('Esc fecha as sessões e devolve o foco ao botão', async ({ page }) => {
  await twoSessions(page)
  await sessionsButton(page).click()
  await expect(panel(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
  await expect(sessionsButton(page)).toBeFocused()
})

test('paciente com um plano só não tem sessão anterior; ao começar outro, passa a ter', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  const plan = await api.post(`/patients/${patient.id}/plans`, { points: [TESTA] })
  await api.post(`/plans/${plan.id}/apply`)
  await page.goto(planningUrl(patient))
  await expect(page.locator('.hotspot.filled')).toHaveCount(1)
  await expect(sessionsButton(page)).toHaveCount(0)

  await page.getByRole('button', { name: 'Novo plano a partir deste' }).click()
  await expect(sessionsButton(page)).toBeVisible()
})

for (const { name, viewport } of [
  { name: 'computador', viewport: { width: 1440, height: 900 } },
  { name: 'tablet deitado', viewport: { width: 1180, height: 820 } },
  { name: 'celular', viewport: { width: 390, height: 844 } },
]) {
  test.describe(`${name} (${viewport.width}x${viewport.height})`, () => {
    test.use({ viewport })

    test('o rosto inteiro aparece na primeira tela, com alertas na ficha', async ({ page }) => {
      const api = await signIn(page)
      const patient = await createPatient(api, 'Fernanda Lins de Albuquerque')
      await saveAnamnesis(api, patient, { alergias: 'Dipirona', autoimune: 'Lúpus' })
      await api.post(`/patients/${patient.id}/plans`, { points: [TESTA, MALAR] })
      await page.goto(planningUrl(patient))
      await expect(page.locator('.clinical-alerts .chip')).toHaveCount(2)
      await expect(page.locator('.hotspot.filled')).toHaveCount(2)

      const stage = await page.locator('.stage').boundingBox()
      const tabbar = await page.locator('.tabbar').boundingBox()
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
      expect(stage.y + stage.height, 'fim do rosto').toBeLessThanOrEqual((tabbar?.y ?? viewport.height) + 1)
      expect(stage.height, 'altura do rosto').toBeGreaterThan(viewport.height * 0.45)
      await expect(page.getByRole('button', { name: 'Marcar como aplicado' }), 'o próximo passo do plano salvo').toBeInViewport({ ratio: 1 })
    })
  })
}

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('o que não é salvar fica em "Mais opções do plano"; escolher uma sessão volta para o rosto', async ({ page }) => {
    const { errors } = await twoSessions(page)
    await expect(sessionsButton(page)).toBeHidden()
    const more = page.getByRole('button', { name: 'Mais opções do plano' })
    await more.click()
    for (const name of [/^Observações/, 'Gerar orçamento', 'Marcar como aplicado']) {
      await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
    }
    await expect(page.getByLabel('Ir para região')).toBeInViewport({ ratio: 1 })

    await sessionsButton(page).click()
    await expect(page.getByRole('button', { name: /^Observações/ }), 'o menu fecha').toBeHidden()
    await underneath(page).click()
    await expect(panel(page), 'a lista cobriria o rosto').toHaveCount(0)
    await expect(page.locator('.past-mark')).toHaveCount(2)
    expect(errors).toEqual([])
  })
})
