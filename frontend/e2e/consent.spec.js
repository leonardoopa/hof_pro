// Prontuário e termos: o que falta assinar, o que já foi assinado e o lote de cada ponto aplicado.
import { expect, test } from '@playwright/test'
import { collectPageErrors, createPatient, createPlan, signIn, signTerm } from './helpers.js'

test.use({ timezoneId: 'America/Sao_Paulo' })

const section = (page, name) => page.getByRole('region', { name, exact: true })
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

async function draw(page, canvas) {
  await canvas.scrollIntoViewIfNeeded()
  const box = await canvas.boundingBox()
  await page.mouse.move(box.x + 30, box.y + 40)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 })
  await page.mouse.move(box.x + box.width - 30, box.y + 40, { steps: 6 })
  await page.mouse.up()
}

/** Dois tratamentos no plano e só o termo da toxina assinado. */
async function halfSigned(page, api) {
  const patient = await createPatient(api, 'Clara Nunes')
  await createPlan(api, patient, ['testa', 'botox'], ['malar', 'preenchimento'])
  return { patient, signature: await signTerm(page, api, patient, 'botox') }
}

/** Aplicações em dias diferentes: a API só aplica com a data de agora, então a resposta vem montada. */
async function appliedOn(page, patient, uses) {
  const base = {
    plan_id: 1, treatment: 'botox', unit: 'U', technique: 'bolus', depth: '', product: 'Marca E2E Toxina 100U', anvisa_registration: '',
    lot_number: 'TX-7', lot_expires_on: '2027-02-01', point_key: '',
  }
  const rows = uses.map((use, i) => ({ ...base, id: uses.length - i, ...use }))
  await page.route(`**/api/patients/${patient.id}/traceability`, (route) =>
    route.fulfill({ json: { patient_id: patient.id, patient_name: patient.full_name, professional: 'Profissional E2E', rows } }),
  )
}

test('o que falta assinar vem primeiro, com a ação principal, e o assinado fica com o dia e a hora', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const { patient } = await halfSigned(page, api)
  await page.goto(`/pacientes/${patient.id}/prontuario`)

  const terms = section(page, 'Termos do procedimento')
  await expect(terms).toContainText('Falta assinar 1 dos 2 termos do plano mais recente.')
  const [missing, signed] = [terms.locator('.term-row').nth(0), terms.locator('.term-row').nth(1)]
  await expect(missing).toContainText('Preenchimento')
  await expect(missing).toContainText('Falta assinar')
  await expect(missing.getByRole('button', { name: 'Coletar assinatura' })).toHaveClass(/primary/)
  await expect(signed).toContainText('Toxina botulínica')
  await expect(signed).toContainText(/Assinado em \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}(?!:)/)

  // Uma ação principal só: a autorização de imagem é opcional e não disputa com o termo que falta.
  await expect(page.locator('.consent .btn.primary')).toHaveCount(1)
  await expect(section(page, 'Uso de imagem')).toContainText('Sem autorização')

  await signTerm(page, api, patient, 'preenchimento')
  await page.reload()
  await expect(terms).toContainText('Os 2 termos do plano mais recente estão assinados.')
  await expect(page.locator('.consent .btn.primary')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('assinaturas registradas: quem, quando e o código curto, sem termo técnico', async ({ page }) => {
  const api = await signIn(page)
  const { patient, signature } = await halfSigned(page, api)
  await page.goto(`/pacientes/${patient.id}/prontuario`)

  const row = section(page, 'Assinaturas registradas').getByRole('row').filter({ hasText: 'Toxina botulínica' })
  await expect(row).toContainText('Versão 1')
  await expect(row).toContainText('Clara Nunes')
  await expect(row.locator('code')).toHaveText(signature.document_hash.slice(0, 12))
  await expect(row.locator('code')).toHaveAttribute('title', signature.document_hash)
  await expect(page.locator('.consent')).not.toContainText(/hash|sha-?256|\bv1\b|data\/hora|pdf/i)

  // O documento assinado abre numa aba, pronto para imprimir.
  const [opened] = await Promise.all([page.waitForEvent('popup'), row.getByRole('button', { name: 'Imprimir' }).click()])
  await expect(opened.getByRole('heading', { level: 1 })).toContainText('Toxina botulínica')
  await expect(opened.locator('body')).toContainText('Este documento é igual ao que foi assinado.')
})

test('rastreabilidade: um bloco por dia, com região, ponto, produto, lote, validade e quantidade', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  await appliedOn(page, patient, [
    { applied_at: '2026-12-09T18:40:00Z', region: 'glabela', point_key: 'procero', amount: 4 },
    { applied_at: '2026-12-09T18:40:00Z', region: 'testa', point_key: 'frontal_central', amount: 3.5 },
    { applied_at: '2026-06-02T12:00:00Z', region: 'malar', treatment: 'preenchimento', unit: 'ml', product: 'Marca E2E Volume', lot_number: 'AH-1', amount: 0.8 },
  ])
  await page.goto(`/pacientes/${patient.id}/prontuario`)

  const trace = section(page, 'Rastreabilidade')
  await expect(trace.locator('h3.figure')).toHaveText(['09/12/2026', '02/06/2026'])
  await expect(trace).toContainText('7,5 U de Botox em 2 aplicações, às 15:40')
  const [first, second] = [trace.getByRole('table', { name: /09\/12\/2026/ }), trace.getByRole('table', { name: /02\/06\/2026/ })]
  await expect(first.getByRole('columnheader')).toHaveText(['Região', 'Ponto', 'Produto', 'Lote', 'Validade', 'Quantidade'])
  // de cima para baixo no rosto: a testa antes da glabela
  await expect(first.getByRole('row').nth(1).locator('th, td')).toHaveText(['Testa', 'Frontal central', 'Marca E2E Toxina 100U', 'TX-7', '01/02/2027', '3,5 U'])
  await expect(first.getByRole('row').nth(2)).toContainText('Glabela')
  await expect(second.getByRole('row')).toHaveCount(2)
  await expect(second.getByRole('row').nth(1)).toContainText('0,8 ml')
  await expect(trace.getByRole('button', { name: 'Cartão de rastreabilidade' })).toBeVisible()
})

test('paciente novo: cada seção vazia diz o que fazer, e a ficha completa está a um clique', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  await page.goto(`/pacientes/${patient.id}/prontuario`)
  await expect(section(page, 'Termos do procedimento').getByRole('link', { name: 'planejamento' })).toBeVisible()
  await expect(section(page, 'Assinaturas registradas')).toContainText('Nenhuma assinatura ainda')
  await expect(section(page, 'Rastreabilidade').getByRole('link', { name: 'planejamento' })).toBeVisible()

  await page.locator('.consent').getByRole('link', { name: 'Ficha completa' }).click()
  await expect(page).toHaveURL(`/pacientes/${patient.id}/ficha`)
  expect(errors).toEqual([])
})

test('erro ao abrir um documento: a mensagem vem para a tela, e a página só rola se precisar', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  await appliedOn(page, patient, Array.from({ length: 24 }, () => ({ applied_at: '2026-12-09T18:40:00Z', region: 'testa', amount: 2 })))
  await page.route(`**/api/patients/${patient.id}/traceability/print`, (route) => route.fulfill({ status: 500, json: { detail: 'Falha simulada' } }))
  await page.goto(`/pacientes/${patient.id}/prontuario`)
  const card = page.getByRole('button', { name: 'Cartão de rastreabilidade' })
  const message = page.getByRole('alert').filter({ hasText: 'Falha simulada' })

  // Clique pelo DOM, que não rola até o botão: a mensagem nasce na tela e nada se mexe.
  await expect(card).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 100))
  await card.evaluate((button) => button.click())
  await expect(message).toBeInViewport()
  expect(await page.evaluate(() => window.scrollY)).toBe(100)

  // No fim da página, a mensagem fica fora da tela até o erro voltar.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect(message).not.toBeInViewport()
  await card.evaluate((button) => button.click())
  await expect(message).toBeInViewport()
})

test('com os dados ocultos, o nome de quem assinou não aparece nem vira sugestão', async ({ page }) => {
  const api = await signIn(page)
  const { patient } = await halfSigned(page, api)
  await api.post(`/patients/${patient.id}/anonymize`)
  await page.goto(`/pacientes/${patient.id}/prontuario`)
  await expect(section(page, 'Assinaturas registradas')).toContainText('Nome oculto')
  await expect(page.locator('body')).not.toContainText('Clara Nunes')
  await section(page, 'Uso de imagem').getByRole('button', { name: 'Coletar assinatura' }).click()
  await expect(page.getByRole('dialog').getByLabel('Nome de quem assina')).toHaveValue('')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Mostrar dados' }).click()
  await expect(section(page, 'Assinaturas registradas')).toContainText('Clara Nunes')
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a janela de assinatura cabe inteira na tela, e "Limpar" apaga o traço', async ({ page }) => {
    const errors = collectPageErrors(page)
    const api = await signIn(page)
    const { patient } = await halfSigned(page, api)
    await page.goto(`/pacientes/${patient.id}/prontuario`)
    const collect = page.locator('.term-row').first().getByRole('button', { name: 'Coletar assinatura' })
    await expect(collect).toBeVisible()
    const tabs = await page.locator('.tabbar').boundingBox()
    const action = await collect.boundingBox()
    expect(action.y + action.height, 'a assinatura que falta aparece sem rolar').toBeLessThanOrEqual(tabs.y)
    await collect.click()

    const dialog = page.getByRole('dialog')
    const canvas = dialog.getByLabel('Campo de assinatura')
    const clear = dialog.getByRole('button', { name: 'Limpar' })
    const sign = dialog.getByRole('button', { name: 'Assinar' })
    const parts = [dialog.getByRole('region', { name: 'Texto do termo' }), dialog.getByLabel('Nome de quem assina'), canvas, clear, sign]
    // 664 px é o que sobra num celular comum com as barras do navegador à vista
    for (const height of [844, 664]) {
      await page.setViewportSize({ width: 390, height })
      for (const part of parts) await expect(part, `tela de ${height} px`).toBeInViewport({ ratio: 1 })
    }
    const [field, button] = [await canvas.boundingBox(), await clear.boundingBox()]
    expect(Math.abs(field.y - (button.y + button.height)), '"Limpar" encosta no campo').toBeLessThan(24)

    await dialog.getByRole('checkbox').check()
    await expect(sign, 'sem desenho o botão fica desligado').toBeDisabled()
    await draw(page, canvas)
    await expect(sign).toBeEnabled()
    await clear.click()
    await expect(sign).toBeDisabled()
    await draw(page, canvas)
    await sign.click()
    await expect(page.getByRole('status').filter({ hasText: 'Assinatura registrada' })).toBeVisible()
    await expect(section(page, 'Termos do procedimento')).toContainText('Os 2 termos do plano mais recente estão assinados.')
    expect(errors).toEqual([])
  })

  test('prontuário cheio não rola de lado, e os botões têm alvo de 44 px', async ({ page }) => {
    const api = await signIn(page)
    const { patient } = await halfSigned(page, api)
    await appliedOn(page, patient, [
      { applied_at: '2026-12-09T18:40:00Z', region: 'periorbital', point_key: 'inferior', product: 'Marca E2E Toxina botulínica 100U', amount: 3 },
    ])
    await page.goto(`/pacientes/${patient.id}/prontuario`)
    await expect(section(page, 'Rastreabilidade').getByRole('table')).toContainText('Pé de galinha inferior')
    expect(await overflow(page)).toBeLessThanOrEqual(0)
    const small = await page.locator('.consent').locator('button, a.btn').evaluateAll((all) => all.filter((el) => el.offsetHeight < 44).map((el) => el.textContent))
    expect(small).toEqual([])
  })
})
