import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { blockFaceDetection, collectPageErrors, createPatient, signIn, syntheticPhoto } from './helpers.js'

// launchOptions força outro navegador: só pode ser definido no topo do arquivo. Nos outros fluxos a câmera falsa não atrapalha.
test.use({
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
  permissions: ['camera'],
})

const appErrors = (errors) => errors.filter((line) => !line.includes('net::ERR_FAILED'))
const toast = (page, text) => page.getByRole('status').filter({ hasText: text })
const todayBR = () => new Date().toLocaleDateString('pt-BR')

async function appliedPlan(api, patient, page) {
  const product = await api.post('/inventory/products', { brand: 'Marca E2E', name: 'Ácido hialurônico', kind: 'preenchedor', unit: 'ml' })
  const lot = await api.post('/inventory/lots', { product_id: product.id, number: 'L-SMOKE', expires_on: '2099-12-31', quantity: 10 })
  const photo = await api.upload(`/patients/${patient.id}/photos`, await syntheticPhoto(page))
  const plan = await api.post(`/patients/${patient.id}/plans`, {
    photo_id: photo.id,
    title: 'Plano E2E',
    notes: '',
    points: [{ region: 'malar', point_key: 'lateral', treatment: 'preenchimento', x: 0.33, y: 0.52, amount: 0.5, lot_id: lot.id }],
  })
  await api.post(`/plans/${plan.id}/apply`)
  return { lot, plan }
}

test('anamnese: "Sim" exige descrição e depois salva', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  const [question] = await api.get('/anamnesis/questions')
  await page.goto(`/pacientes/${patient.id}/anamnese`)

  await page.getByRole('group', { name: question.text }).getByRole('button', { name: 'Sim' }).click()
  await page.getByRole('button', { name: 'Salvar anamnese' }).click()
  await expect(page.getByText('Descreva a resposta de todas as perguntas')).toBeInViewport()
  const detail = page.getByLabel(`${question.text} — ${question.detail_prompt}`)
  await expect(detail, 'o cursor já está no que falta').toBeFocused()

  await detail.fill('Alergia a lidocaína')
  await page.getByRole('button', { name: 'Salvar anamnese' }).click()
  await expect(toast(page, 'Anamnese salva')).toBeVisible()
  const saved = await api.get(`/patients/${patient.id}/anamnesis`)
  expect(saved.answers).toContainEqual({ question_id: question.id, answer: true, detail: 'Alergia a lidocaína', choices: [] })

  // Salva a anamnese, o atalho leva à etapa seguinte.
  await page.getByRole('button', { name: 'Ir para prontuário e termos' }).click()
  await expect(page).toHaveURL(new RegExp(`/pacientes/${patient.id}/prontuario$`))
  expect(errors).toEqual([])
})

test('erro ao salvar: a mensagem aparece junto do botão, sem tirar a pessoa do lugar nem perder a resposta', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  const [question] = await api.get('/anamnesis/questions')
  await page.route(`**/api/patients/${patient.id}/anamnesis`, (route) =>
    route.request().method() === 'PUT' ? route.fulfill({ status: 500, json: { detail: 'Falha simulada' } }) : route.continue(),
  )
  await page.goto(`/pacientes/${patient.id}/anamnese`)
  const no = page.getByRole('group', { name: question.text }).getByRole('button', { name: 'Não' })
  const save = page.getByRole('button', { name: 'Salvar anamnese' })
  await no.click()

  // A barra de salvar acompanha a rolagem: no meio do formulário o botão e a mensagem estão à vista e a página não se mexe.
  await page.evaluate(() => window.scrollTo(0, 500))
  await expect(save).toBeInViewport({ ratio: 1 })
  await save.click()
  await expect(page.getByRole('alert').filter({ hasText: 'Falha simulada' })).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => window.scrollY)).toBe(500)
  await expect(no).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.save-bar')).toContainText('1 alteração não salva')
})

test('anamnese: cada alteração salva vira uma versão e as anteriores continuam lá', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  const [question] = await api.get('/anamnesis/questions')
  await page.goto(`/pacientes/${patient.id}/anamnese`)
  const save = page.getByRole('button', { name: 'Salvar anamnese' })
  const group = page.getByRole('group', { name: question.text })
  const detail = page.getByLabel(`${question.text} — ${question.detail_prompt}`)
  const versions = page.locator('details.version')
  const bar = page.locator('.save-bar')
  await expect(save).toBeVisible()
  await expect(page.getByText('Histórico de versões')).toHaveCount(0)
  await expect(bar).toContainText('Nada salvo ainda. Faltam 15 perguntas de saúde.')

  await group.getByRole('button', { name: 'Não' }).click()
  await expect(bar).toContainText('1 alteração não salva. Faltam 14 perguntas de saúde.')
  await save.click()
  await expect(toast(page, 'Anamnese salva')).toBeVisible()
  await expect(versions).toHaveCount(1)
  await expect(versions.first().locator('summary')).toContainText('Primeira versão guardada')

  // Salvar sem mudar nada não cria versão.
  await save.click()
  await expect(toast(page, 'Nada mudou: continua a versão 1')).toBeVisible()
  expect(await api.get(`/patients/${patient.id}/anamnesis/versions`)).toHaveLength(1)

  // Mudar e voltar atrás não é alteração.
  await group.getByRole('button', { name: 'Sim' }).click()
  await expect(bar).toContainText(/1 alteração não salva desde a versão 1, de .+ Falta descrever 1 resposta “Sim”\./)
  await group.getByRole('button', { name: 'Não' }).click()
  await expect(bar).toContainText('Versão 1, salva em')

  await group.getByRole('button', { name: 'Sim' }).click()
  await detail.fill('Alergia a lidocaína')
  await save.click()
  await expect(versions).toHaveCount(2)
  await expect(page.getByText(/^Versão 2, salva em/)).toBeVisible()

  const latest = versions.first()
  for (const text of ['Versão 2', 'Atual', '1 alteração']) await expect(latest.locator('summary')).toContainText(text)
  await expect(latest.locator('summary')).toContainText(/Salva por Profissional E2E em \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}\./)
  await latest.locator('summary').click()
  const changed = latest.locator('.changed li')
  await expect(changed).toHaveCount(1)
  for (const text of [question.text, 'Sim: Alergia a lidocaína', 'Antes: Não']) await expect(changed).toContainText(text)

  // A versão antiga continua como foi salva, também depois de recarregar. O formulário segue na atual.
  await page.reload()
  await expect(detail).toHaveValue('Alergia a lidocaína')
  const oldest = versions.last()
  await expect(oldest.locator('summary')).not.toContainText('Atual')
  await oldest.locator('summary').click()
  const row = oldest.locator('li', { hasText: question.text })
  await expect(row).toContainText('Não')
  await expect(row).not.toContainText('lidocaína')
  await expect(oldest.locator('.changed')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('termos: só aparecem os dos tratamentos do plano, mais o de uso de imagem', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  const terms = await api.get('/consent/terms')
  const termRow = (kind) => page.locator('.term-row').filter({ hasText: terms.find((t) => t.kind === kind).title })
  await page.goto(`/pacientes/${patient.id}/prontuario`)
  await expect(page.getByText('Nenhum tratamento no plano ainda')).toBeVisible()
  await expect(page.locator('.term-row')).toHaveCount(1)
  await expect(termRow('uso_imagem')).toBeVisible()

  await api.post(`/patients/${patient.id}/plans`, {
    points: [
      { region: 'testa', treatment: 'botox', x: 0.5, y: 0.2, amount: 4 },
      { region: 'malar', treatment: 'preenchimento', x: 0.3, y: 0.5, amount: 0 }, // sem quantidade não pede termo
    ],
  })
  await page.reload()
  await expect(termRow('botox')).toBeVisible()
  await expect(termRow('preenchimento')).toHaveCount(0)
  await expect(page.locator('.term-row')).toHaveCount(2)
  expect(errors).toEqual([])
})

test('termo de uso de imagem: assinado desenhando no canvas e depois revogado', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  const terms = await api.get('/consent/terms')
  const term = terms.find((t) => t.kind === 'uso_imagem')
  await page.goto(`/pacientes/${patient.id}/prontuario`)

  const termRow = page.locator('.term-row').filter({ hasText: term.title })
  await termRow.getByRole('button', { name: 'Coletar assinatura' }).click()
  const dialog = page.getByRole('dialog', { name: term.title })
  await dialog.getByLabel('Nome de quem assina').fill('Paciente E2E')
  await dialog.getByRole('checkbox').check()
  await expect(dialog.getByRole('button', { name: 'Assinar' }), 'sem desenho o botão fica desligado').toBeDisabled()

  await dialog.locator('canvas').scrollIntoViewIfNeeded()
  const box = await dialog.locator('canvas').boundingBox()
  await page.mouse.move(box.x + 30, box.y + 30)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 })
  await page.mouse.move(box.x + box.width - 30, box.y + 30, { steps: 6 })
  await page.mouse.up()

  await dialog.getByRole('button', { name: 'Assinar' }).click()
  await expect(toast(page, 'Assinatura registrada')).toBeVisible()
  await expect(termRow.locator('.term-state')).toContainText('Assinado em')
  await expect.soft(termRow.locator('.term-state'), 'a data é a do dia local da assinatura').toContainText(`Assinado em ${todayBR()}, `)

  await termRow.getByRole('button', { name: 'Revogar' }).click()
  const confirm = page.getByRole('dialog', { name: 'Revogar autorização' })
  await confirm.getByRole('button', { name: 'Revogar' }).click()
  await expect(toast(page, 'Autorização revogada')).toBeVisible()
  await expect(termRow.locator('.term-state')).toContainText(`Autorização revogada em ${todayBR()}, `)
  expect(errors).toEqual([])
})

test('prontuário: rastreabilidade mostra a região e o nome do ponto', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  await appliedPlan(api, patient, page)
  await page.goto(`/pacientes/${patient.id}/prontuario`)
  const row = page.locator('tr').filter({ hasText: 'L-SMOKE' })
  await expect(row.locator('th, td')).toHaveText(['Malar', 'Malar lateral', 'Marca E2E Ácido hialurônico', 'L-SMOKE', '31/12/2099', '0,5 ml'])
  expect(errors).toEqual([])
})

test('evolução: com duas fotos abre a comparação antes e depois', async ({ page }) => {
  const errors = collectPageErrors(page)
  await blockFaceDetection(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  await page.goto(`/pacientes/${patient.id}/evolucao`)
  await expect(page.getByText('Este paciente ainda não tem fotos.')).toBeVisible()

  await page.locator('input[type=file]').setInputFiles(await syntheticPhoto(page))
  await expect(page.getByText('Este paciente tem apenas uma foto.')).toBeVisible()
  await page.locator('input[type=file]').setInputFiles(await syntheticPhoto(page, { width: 600, height: 800 }))

  await expect(page.locator('.evo-pickers select')).toHaveCount(2)
  await expect(page.locator('canvas').first()).toBeVisible()
  expect(appErrors(errors)).toEqual([])
})

test('evolução: foto da etiqueta fica no próprio card e fora da comparação', async ({ page }) => {
  const errors = collectPageErrors(page)
  await blockFaceDetection(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  const path = `/patients/${patient.id}/photos`
  await api.upload(path, await syntheticPhoto(page), 'etiqueta')
  await page.goto(`/pacientes/${patient.id}/evolucao`)
  const labels = page.getByRole('region', { name: 'Etiquetas dos produtos' })
  const thumbs = labels.getByRole('button', { name: /^Ampliar etiqueta de / })
  // A etiqueta não conta como foto do rosto: a comparação continua vazia e o card aparece abaixo dela.
  await expect(page.getByText('Este paciente ainda não tem fotos.')).toBeVisible()
  await expect(thumbs).toHaveCount(1)

  const older = await api.upload(path, await syntheticPhoto(page), 'frontal')
  const newer = await api.upload(path, await syntheticPhoto(page, { width: 600, height: 800 }), 'frontal')
  await page.reload()
  const pickers = page.locator('.evo-pickers select')
  const comparesFaces = async () => {
    await expect(pickers.nth(0)).toHaveValue(String(older.id))
    await expect(pickers.nth(1)).toHaveValue(String(newer.id))
    await expect(pickers.nth(0).locator('option')).toHaveCount(2)
    await expect(pickers.nth(1).locator('option')).toHaveCount(2)
  }
  await comparesFaces()
  await expect(page.getByLabel('Tipo da nova foto').locator('option', { hasText: 'Etiqueta' })).toHaveCount(0)

  // Pela tela: o botão do card abre o seletor de arquivo e a foto vai como etiqueta, a mais nova primeiro.
  const chooser = page.waitForEvent('filechooser')
  await labels.getByRole('button', { name: 'Enviar foto da etiqueta' }).click()
  await (await chooser).setFiles(await syntheticPhoto(page, { width: 1000, height: 700 }))
  await expect(toast(page, 'Etiqueta adicionada.')).toBeVisible()
  await expect(thumbs).toHaveCount(2)
  await expect(labels.locator('.evo-label-date').first()).toContainText(todayBR())
  const listed = await api.get(path)
  expect(listed.map((p) => p.kind)).toEqual(['etiqueta', 'frontal', 'frontal', 'etiqueta'])
  await comparesFaces()
  // Com a etiqueta como foto mais nova, a escolha padrão continua nas fotos do rosto.
  await page.reload()
  await comparesFaces()
  await expect(page.locator('canvas').first()).toBeVisible()

  await thumbs.first().click()
  const dialog = page.getByRole('dialog', { name: /^Etiqueta de / })
  await expect(dialog.locator('img')).toHaveJSProperty('naturalWidth', 1000)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await thumbs.first().focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Fechar' }).click()
  await expect(dialog).toHaveCount(0)
  expect(appErrors(errors)).toEqual([])
})

test('evolução: a câmera da etiqueta usa a câmera traseira e não mostra o guia de pose', async ({ page }) => {
  const errors = collectPageErrors(page)
  await blockFaceDetection(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = (constraints) => {
      window.__facingMode = constraints.video.facingMode
      return original(constraints)
    }
  })
  await page.goto(`/pacientes/${patient.id}/evolucao`)

  await page.getByRole('button', { name: 'Tirar foto da etiqueta' }).click()
  const dialog = page.getByRole('dialog', { name: 'Tirar foto da etiqueta' })
  await expect(dialog.getByText('Etiqueta inteira no quadro, sem reflexo, com lote e validade legíveis.')).toBeVisible()
  await expect(dialog.getByText('Guia de pose')).toHaveCount(0)
  await expect(dialog.locator('.pose-guide')).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Capturar' })).toBeEnabled({ timeout: 15_000 })
  expect(await page.evaluate(() => window.__facingMode)).toBe('environment')
  await dialog.getByRole('button', { name: 'Capturar' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Etiquetas dos produtos' }).getByRole('button', { name: /^Ampliar etiqueta de / })).toHaveCount(1)
  await expect(page.getByText('Este paciente ainda não tem fotos.')).toBeVisible()
  expect((await api.get(`/patients/${patient.id}/photos`)).map((p) => p.kind)).toEqual(['etiqueta'])
  expect(appErrors(errors)).toEqual([])
})

test('evolução: com fotos, o planejamento abre no rosto de referência, e ocultar dados esconde as etiquetas', async ({ page }) => {
  const errors = collectPageErrors(page)
  await blockFaceDetection(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  const path = `/patients/${patient.id}/photos`
  await api.upload(path, await syntheticPhoto(page, { width: 800, height: 1000 }), 'frontal')
  await api.upload(path, await syntheticPhoto(page, { width: 1000, height: 700 }), 'etiqueta')
  await page.goto(`/pacientes/${patient.id}/planejamento`)
  // As fotos ficam para o antes e depois: o planejamento é sempre sobre o rosto de referência.
  await expect(page.getByAltText('Rosto simétrico de referência')).toBeVisible()
  await expect(page.getByAltText('Foto frontal do paciente')).toHaveCount(0)

  await page.getByRole('link', { name: 'Evolução' }).click()
  const labels = page.getByRole('region', { name: 'Etiquetas dos produtos' })
  await expect(labels.locator('img')).toHaveCount(1)
  await page.getByRole('button', { name: 'Ocultar dados' }).click()
  await page.getByRole('dialog', { name: 'Ocultar dados do paciente' }).getByRole('button', { name: 'Ocultar dados' }).click()
  await expect(page.getByRole('heading', { name: 'Fotos ocultas' })).toBeVisible()
  await expect(labels).toHaveCount(0)
  await page.getByRole('button', { name: 'Mostrar dados' }).click()
  await expect(labels.locator('img')).toHaveCount(1)
  expect(appErrors(errors)).toEqual([])
})

test('evolução: falha ao enviar a etiqueta mostra o erro e os botões voltam a funcionar', async ({ page }) => {
  const errors = collectPageErrors(page)
  await blockFaceDetection(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  await page.goto(`/pacientes/${patient.id}/evolucao`)
  const labels = page.getByRole('region', { name: 'Etiquetas dos produtos' })
  const send = labels.getByRole('button', { name: 'Enviar foto da etiqueta' })
  const thumbs = labels.getByRole('button', { name: /^Ampliar etiqueta de / })
  const sendLabel = async () => {
    const chooser = page.waitForEvent('filechooser')
    await send.click()
    await (await chooser).setFiles(await syntheticPhoto(page))
  }

  const photos = '**/api/patients/*/photos'
  await page.route(photos, (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'text/plain', body: 'Internal Server Error' }) : route.fallback(),
  )
  await sendLabel()
  await expect(page.getByRole('alert')).toContainText('500')
  await expect(send).toBeEnabled()
  await expect(labels.getByRole('button', { name: 'Tirar foto da etiqueta' })).toBeEnabled()
  await expect(thumbs).toHaveCount(0)

  await page.unroute(photos)
  await sendLabel()
  await expect(toast(page, 'Etiqueta adicionada.')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(thumbs).toHaveCount(1)
  expect((await api.get(`/patients/${patient.id}/photos`)).map((p) => p.kind)).toEqual(['etiqueta'])
  expect(appErrors(errors).filter((line) => !line.includes('status of 500'))).toEqual([])
})

test('estoque: cria produto e lote pela tela', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  await page.goto('/estoque')

  await page.getByRole('button', { name: 'Novo produto' }).click()
  const product = page.getByRole('dialog', { name: 'Novo produto' })
  await product.getByLabel('Marca').fill('Marca E2E')
  await product.getByLabel('Nome').fill('Toxina teste')
  await product.getByLabel('Número do lote').fill('L-PRIMEIRO')
  await product.getByLabel('Validade').fill('2099-12-31')
  await product.getByLabel(/^Quantidade/).fill('5')
  await product.getByRole('button', { name: 'Salvar' }).click()
  await expect(product).toHaveCount(0)

  await page.getByRole('button', { name: 'Entrada de lote' }).click()
  const lot = page.getByRole('dialog', { name: 'Entrada de lote' })
  await lot.getByLabel('Número do lote').fill('L-TELA')
  await lot.getByLabel('Validade').fill('2099-12-31')
  await lot.getByLabel(/^Quantidade/).fill('12,5')
  await lot.getByRole('button', { name: 'Registrar entrada' }).click()
  await expect(lot).toHaveCount(0)

  await expect(page.getByRole('row').filter({ hasText: 'L-TELA' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Excluir/ })).toHaveCount(0) // produto se desativa; lote errado se ajusta com motivo
  const lots = await api.get('/inventory/lots?available=true')
  expect(lots.find((l) => l.number === 'L-TELA')).toMatchObject({ balance: 12.5 })
  expect(errors).toEqual([])
})

test('estoque: cadastra o produto já com o primeiro lote', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  await page.goto('/estoque')

  await page.getByRole('button', { name: 'Novo produto' }).click()
  const product = page.getByRole('dialog', { name: 'Novo produto' })
  await product.getByLabel('Marca').fill('Marca E2E')
  await product.getByLabel('Nome').fill('Preenchedor com lote')
  await product.getByRole('button', { name: 'Salvar' }).click()
  await expect(product, 'sem o lote o formulário não envia').toBeVisible()
  expect(await api.get('/inventory/products')).toEqual([])

  await product.getByLabel('Número do lote').fill('L-NOVO')
  await product.getByLabel('Validade').fill('2099-06-30')
  await product.getByLabel('Quantidade (ml)').fill('2,5')
  await product.getByRole('button', { name: 'Salvar' }).click()
  await expect(product).toHaveCount(0)

  const card = page.getByRole('region', { name: 'Marca E2E Preenchedor com lote' })
  const row = card.getByRole('row').filter({ hasText: 'L-NOVO' })
  await expect(row).toContainText('30/06/2099')
  await expect(row).toContainText('2,5 ml') // vírgula decimal, como no Brasil
  await expect(row).not.toContainText('2.5')
  const more = row.getByRole('button', { name: 'Mais ações do lote L-NOVO' })
  await more.click()
  await page.getByRole('button', { name: 'Histórico do lote L-NOVO' }).click()
  const history = page.getByRole('dialog', { name: 'Histórico do lote L-NOVO' })
  await expect(history.getByRole('listitem')).toContainText('Entrada +2,5 ml')
  await expect(history.getByRole('listitem')).toContainText('saldo 2,5 ml')
  await history.getByRole('button', { name: 'Fechar' }).click()
  await more.click()
  await page.getByRole('button', { name: 'Ajustar saldo do lote L-NOVO' }).click()
  const adjust = page.getByRole('dialog', { name: 'Ajustar saldo do lote L-NOVO' })
  await expect(adjust.getByLabel('Novo saldo (ml)')).toHaveValue('2,5')
  await adjust.getByRole('button', { name: 'Cancelar' }).click()
  const [created] = await api.get('/inventory/lots')
  expect(created).toMatchObject({ number: 'L-NOVO', expires_on: '2099-06-30', initial_quantity: 2.5, balance: 2.5 })
  const moves = await api.get(`/inventory/lots/${created.id}/movements`)
  expect(moves.map((m) => [m.kind, m.delta, m.balance_after])).toEqual([['entrada', 2.5, 2.5]])
  expect(errors).toEqual([])
})

test('estoque: primeiro lote perto de vencer entra nos alertas, e a entrada com o mesmo número dá 409 no modal', async ({ page }) => {
  const errors = collectPageErrors(page)
  await signIn(page)
  await page.goto('/estoque')

  await page.getByRole('button', { name: 'Novo produto' }).click()
  const product = page.getByRole('dialog', { name: 'Novo produto' })
  await product.getByLabel('Marca').fill('Marca E2E')
  await product.getByLabel('Nome').fill('Lote perto de vencer')
  const soon = new Date(Date.now() + 10 * 86_400_000).toLocaleDateString('sv-SE') // dentro dos 30 dias do alerta
  await product.getByLabel('Número do lote').fill('L-PERTO')
  await product.getByLabel('Validade').fill(soon)
  await product.getByLabel('Quantidade (ml)').fill('0,5')
  await product.getByRole('button', { name: 'Salvar' }).click()
  await expect(product).toHaveCount(0)
  await expect(page.getByRole('row').filter({ hasText: 'L-PERTO' })).toContainText(/0[.,]5 ml/)
  const soonBR = soon.split('-').reverse().join('/')
  const attention = page.getByRole('region', { name: 'Precisam de atenção' })
  await expect(attention).toContainText('Marca E2E Lote perto de vencer')
  await expect(attention).toContainText(new RegExp(`Lote L-PERTO vence em \\d+ dias, ${soonBR}`))

  // O número do primeiro lote vale para as próximas entradas do mesmo produto, sem diferenciar maiúsculas.
  await page.getByRole('button', { name: 'Entrada de lote' }).click()
  const entry = page.getByRole('dialog', { name: 'Entrada de lote' })
  await entry.getByLabel('Produto').selectOption({ label: 'Marca E2E Lote perto de vencer' })
  await entry.getByLabel('Número do lote').fill('l-perto')
  await entry.getByLabel('Validade').fill('2099-12-31')
  await entry.getByLabel(/^Quantidade/).fill('1')
  await entry.getByRole('button', { name: 'Registrar entrada' }).click()
  await expect(entry.getByRole('alert')).toContainText('Já existe um lote com esse número para este produto.')
  await expect(entry).toBeVisible()
  expect(errors.filter((line) => !line.includes('status of 409'))).toEqual([])
})

test('relatórios: abre e exporta o CSV de uso', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  const { lot } = await appliedPlan(api, patient, page)
  await page.goto('/relatorios')
  await expect(page.getByRole('heading', { name: 'Relatórios' })).toBeVisible()

  // Cada seção tem o próprio "Exportar CSV": o relatório mensal vem antes do de uso.
  const usage = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Uso por lote e produto' }) })
  const exportButton = usage.getByRole('button', { name: 'Exportar CSV' })
  await expect(exportButton, 'a aplicação de hoje precisa entrar no período padrão').toBeEnabled()
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  expect(download.suggestedFilename()).toMatch(/^uso-.*\.csv$/)
  expect(readFileSync(await download.path(), 'utf8')).toContain(lot.number)
  expect(errors).toEqual([])
})

test('tema: alterna entre claro e escuro e mantém depois de recarregar', async ({ page }) => {
  const errors = collectPageErrors(page)
  await signIn(page)
  await page.goto('/pacientes')
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  await expect(page.getByRole('button', { name: 'Usar tema escuro' })).toBeVisible() // o CSS entra junto com o app
  await expect.poll(background, 'o fundo entra em fade: espera ficar opaco').toMatch(/^rgb\(/)
  const light = await background()

  await page.getByRole('button', { name: 'Usar tema escuro' }).click()
  await expect(page.getByRole('button', { name: 'Usar tema claro' })).toBeVisible()
  await expect.poll(background).not.toBe(light)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Usar tema claro' })).toBeVisible()

  await page.getByRole('button', { name: 'Usar tema claro' }).click()
  await expect.poll(background).toBe(light)
  expect(errors).toEqual([])
})

test('paciente: ocultar dados não apaga, e "Mostrar dados" traz tudo de volta', async ({ page }) => {
  const errors = collectPageErrors(page)
  await blockFaceDetection(page)
  const api = await signIn(page)
  const patient = await createPatient(api, 'Nome Para Ocultar')
  await page.goto(`/pacientes/${patient.id}/planejamento`)
  await expect(page.getByAltText('Rosto simétrico de referência')).toBeVisible()

  await page.getByRole('button', { name: 'Ocultar dados' }).click()
  await page.getByRole('dialog', { name: 'Ocultar dados do paciente' }).getByRole('button', { name: 'Ocultar dados' }).click()
  await expect(page.getByRole('heading', { name: 'Planejamento oculto' })).toBeVisible()
  await expect(page.getByText('Nome Para Ocultar')).toHaveCount(0)
  await expect(page.locator('.stage')).toHaveCount(0)
  expect((await api.get(`/patients/${patient.id}`)).anonymized_at).not.toBeNull()

  await page.getByRole('link', { name: 'Evolução' }).click()
  await expect(page.getByRole('heading', { name: 'Fotos ocultas' })).toBeVisible()
  await page.getByRole('link', { name: 'Planejamento' }).click()
  await page.getByRole('button', { name: 'Mostrar dados' }).click()
  await expect(page.getByRole('heading', { name: 'Nome Para Ocultar' })).toBeVisible()
  await expect(page.locator('.stage')).toBeVisible()
  expect((await api.get(`/patients/${patient.id}`)).anonymized_at).toBeNull()
  expect(errors.filter((line) => !line.includes('net::ERR_FAILED'))).toEqual([])
})

test('paciente: "Mostrar dados" com a tela de planejamento aberta mantém o rascunho', async ({ page }) => {
  const errors = collectPageErrors(page)
  await blockFaceDetection(page)
  const api = await signIn(page)
  const patient = await createPatient(api, 'Nome Com Rascunho')
  await page.goto(`/pacientes/${patient.id}/planejamento`)
  await expect(page.getByAltText('Rosto simétrico de referência')).toBeVisible()
  // Um ponto marcado e as observações são o rascunho que precisa sobreviver a ocultar e mostrar.
  await page.getByLabel('Ir para região').selectOption({ label: 'Nariz' })
  await page.locator('.stage').click()
  await page.getByRole('group', { name: 'Qual tratamento neste ponto?' }).getByRole('button', { name: /^Botox/ }).click()
  await expect(page.locator('.prow')).toHaveCount(1)
  await page.getByRole('button', { name: 'Todas as regiões' }).click()
  await expect(page.locator('.hotspot')).toHaveCount(1)
  // As observações ficam numa janela, aberta pelo botão do cabeçalho.
  const notes = page.getByPlaceholder(/assimetria leve/)
  const notesDialog = page.getByRole('dialog', { name: 'Observações' })
  await page.getByRole('button', { name: /^Observações/ }).click()
  await notes.fill('rascunho sem salvar')
  await notesDialog.getByRole('button', { name: 'Fechar' }).click()
  const reloads = []
  page.on('request', (request) => {
    if (request.url().endsWith(`/patients/${patient.id}/plans`)) reloads.push(request.url())
  })

  await page.getByRole('button', { name: 'Ocultar dados' }).click()
  await page.getByRole('dialog', { name: 'Ocultar dados do paciente' }).getByRole('button', { name: 'Ocultar dados' }).click()
  await expect(page.getByRole('heading', { name: 'Planejamento oculto' })).toBeVisible()
  await page.getByRole('button', { name: 'Mostrar dados' }).click()
  await expect(page.locator('.hotspot')).toHaveCount(1)
  // Dois quadros bastam para os efeitos da tela rodarem: recarregar o plano apagaria o rascunho logo depois.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect(reloads).toEqual([])
  await page.getByRole('button', { name: /^Observações/ }).click()
  await expect(notes).toHaveValue('rascunho sem salvar')
  await notesDialog.getByRole('button', { name: 'Fechar' }).click()
  // A imagem continua carregando depois de ocultar e mostrar.
  const loaded = await page.locator('.stage img').first().evaluate((img) => img.complete && img.naturalWidth > 0)
  expect(loaded).toBe(true)
  await page.getByRole('button', { name: 'Salvar plano' }).click()
  await expect(page.getByText('Plano salvo')).toBeVisible()
  const [saved] = await api.get(`/patients/${patient.id}/plans`)
  const plan = await api.get(`/plans/${saved.id}`)
  expect(plan.notes).toBe('rascunho sem salvar')
  expect(plan.points).toHaveLength(1)
  expect(errors.filter((line) => !line.includes('net::ERR_FAILED'))).toEqual([])
})

test('paciente: arquivar tira da lista sem apagar, e reativar traz de volta', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api, 'Nome Para Arquivar')
  await page.goto(`/pacientes/${patient.id}/anamnese`)
  await page.getByRole('button', { name: 'Arquivar' }).click()
  await page.getByRole('dialog', { name: 'Arquivar paciente' }).getByRole('button', { name: 'Arquivar' }).click()
  await expect(page).toHaveURL(/\/pacientes$/)
  await expect(page.getByText('Nome Para Arquivar')).toHaveCount(0)
  expect(await api.get('/patients')).toEqual([])

  await page.getByRole('button', { name: 'Ver arquivados' }).click()
  await page.getByText('Nome Para Arquivar').click()
  await expect(page.getByText('Arquivado', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Reativar' }).click()
  await expect(page.getByRole('button', { name: 'Arquivar' })).toBeVisible()
  expect((await api.get('/patients')).map((p) => p.id)).toEqual([patient.id])

  await page.goto('/pacientes')
  await page.getByRole('button', { name: 'Ver arquivados' }).click()
  await expect(page.getByText('Nenhum paciente arquivado.')).toBeVisible()
  await page.getByRole('button', { name: 'Ver pacientes ativos' }).click()
  await expect(page.getByText('Nome Para Arquivar')).toBeVisible()
  expect(errors).toEqual([])
})

test('paciente de outro profissional: mostra "não encontrado" sem quebrar a tela', async ({ page }) => {
  const errors = collectPageErrors(page)
  const owner = await signIn(page)
  const patient = await createPatient(owner, 'Paciente Alheio')
  await signIn(page) // o token mais recente vale: o navegador entra como outro profissional
  await page.goto(`/pacientes/${patient.id}/planejamento`)

  await expect(page.getByText('Paciente não encontrado.')).toBeVisible()
  await expect(page.getByText('Paciente Alheio')).toHaveCount(0)
  // o 404 é a própria resposta correta deste cenário; o navegador sempre o registra no console
  expect(errors.filter((line) => !line.includes('status of 404'))).toEqual([])
})

test('as abas seguem a ordem do atendimento', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  await page.goto(`/pacientes/${patient.id}/anamnese`)

  const tabs = page.getByRole('navigation', { name: 'Etapas do atendimento' }).getByRole('link')
  // depois do nome vem o estado da etapa, quando há um (patient-header.spec.js)
  await expect(tabs).toHaveText([
    /^Anamnese/, /^Prontuário \/ Termos/, /^Planejamento/, /^Evolução/, /^Resumo e Orientações/, /^Intercorrências/, /^Histórico/,
  ])
})
