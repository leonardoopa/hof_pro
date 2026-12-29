// Ficha completa: o documento que a profissional imprime ou entrega ao paciente.
import { expect, test } from '@playwright/test'
import { collectPageErrors, createPatient, saveAnamnesis, signIn, signTerm, syntheticPhoto } from './helpers.js'

test.use({ timezoneId: 'America/Sao_Paulo' })

const today = new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' })

/** Paciente com alergia, termo assinado e uma sessão aplicada: toxina com lote e um preenchimento sem lote. */
async function treated(page, api) {
  const patient = await api.post('/patients', { full_name: 'Clara Nunes', birth_date: '1990-01-02', phone: '11988887777', cpf: '529.982.247-25' })
  await saveAnamnesis(api, patient, { alergias: 'Dipirona' })
  const product = await api.post('/inventory/products', { brand: 'Marca E2E', name: 'Toxina 100U', kind: 'toxina', unit: 'U', anvisa_registration: '12345' })
  const lot = await api.post('/inventory/lots', { product_id: product.id, number: 'TX-7', expires_on: '2099-12-31', quantity: 100 })
  const toxin = { region: 'glabela', treatment: 'botox', y: 0.4, technique: 'bolus', depth: 'intramuscular', lot_id: lot.id }
  const plan = await api.post(`/patients/${patient.id}/plans`, {
    title: 'Terço superior',
    points: [
      { ...toxin, x: 0.5, amount: 4, point_key: 'procero' },
      { ...toxin, x: 0.46, amount: 3, point_key: 'corrugador_medial_d' },
      { region: 'malar', treatment: 'preenchimento', x: 0.3, y: 0.55, amount: 0.8 },
    ],
  })
  await signTerm(page, api, patient, 'botox')
  await api.post(`/plans/${plan.id}/apply`)
  return patient
}

const row = (page, name) => page.getByRole('row').filter({ hasText: name })

test('a ficha junta anamnese, sessões com mapa, lotes e termos num documento só', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await treated(page, api)
  await page.goto(`/pacientes/${patient.id}/historico`)
  await page.locator('.patient-head').getByRole('link', { name: 'Ficha completa' }).click()
  await expect(page).toHaveURL(`/pacientes/${patient.id}/ficha`)
  await expect(page.getByRole('heading', { level: 1, name: 'Clara Nunes' })).toBeVisible()
  await expect(page).toHaveTitle('Ficha completa | HOF PRO') // o nome não vai para a aba do navegador
  await expect(page.locator('.rail')).toHaveCount(0)

  const sheet = page.getByRole('main')
  await expect(sheet).toContainText('529.982.247-25')
  await expect(page.getByRole('list', { name: 'Alertas clínicos' })).toContainText(/Alergia:?\s*Dipirona/)
  await expect(sheet).toContainText(`1 sessão, em ${today}: 7 U de Botox e 0,8 ml de preenchimento.`)

  // anamnese: a resposta que importa e as perguntas negadas, todas
  const anamnesis = page.getByRole('region', { name: 'Anamnese' })
  await expect(anamnesis).toContainText('Sim: Dipirona')
  await expect(anamnesis).toContainText('Ainda sem a assinatura do paciente')

  // a sessão: mapa, dose de cada ponto, produto e lote
  const session = page.getByRole('article', { name: today })
  await expect(session.getByRole('img', { name: '3 pontos aplicados' })).toBeVisible()
  await expect(session).toContainText('Terço superior')
  await expect(row(page, 'Glabela')).toContainText('Prócero 4 U, Corrugador medial D 3 U')
  await expect(row(page, '7 U')).toContainText('Marca E2E Toxina 100U, lote TX-7, validade 31/12/2099, registro Anvisa 12345')
  await expect(row(page, '0,8 ml')).toContainText('Sem lote registrado')
  await expect(row(page, 'Malar, lado direito')).toBeVisible()

  await expect(page.getByRole('region', { name: 'Termos assinados' }).getByRole('row').nth(1)).toContainText('Clara Nunes')
  await expect(page.getByRole('region', { name: 'Intercorrências' })).toContainText('Nenhuma intercorrência registrada.')
  await expect(page.locator('.sheet-sign')).toContainText('Profissional E2E')

  await page.getByRole('link', { name: 'Voltar ao paciente' }).click()
  await expect(page).toHaveURL(new RegExp(`/pacientes/${patient.id}/`))
  await expect(page.locator('.patient-head')).toBeVisible()
  expect(errors).toEqual([])
})

test('impresso sai só o documento, em cores claras, e o arquivo leva o nome do paciente', async ({ page }) => {
  const api = await signIn(page)
  const patient = await treated(page, api)
  await page.addInitScript(() => {
    localStorage.setItem('hofpro.theme', 'dark')
    window.print = () => {
      window.dispatchEvent(new Event('beforeprint'))
      window.printedAs = document.title
      window.dispatchEvent(new Event('afterprint'))
    }
  })
  await page.goto(`/pacientes/${patient.id}/ficha`)
  await page.getByRole('button', { name: 'Imprimir ou salvar em PDF' }).click()
  expect(await page.evaluate(() => window.printedAs)).toBe('Ficha de Clara Nunes')
  await expect(page).toHaveTitle('Ficha completa | HOF PRO')

  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button', { name: 'Imprimir ou salvar em PDF' })).toBeHidden()
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toHaveCSS('color', 'rgb(42, 34, 54)')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)') // sem o fundo escuro da tela
  // cada folha diz de quem é
  expect(await page.locator('style').allTextContents()).toContainEqual(expect.stringContaining('"Ficha de Clara Nunes"'))
})

test('com os dados ocultos, o documento não identifica o paciente e mantém a rastreabilidade', async ({ page }) => {
  const api = await signIn(page)
  const patient = await treated(page, api)
  await api.upload(`/patients/${patient.id}/photos`, await syntheticPhoto(page))
  await api.post(`/patients/${patient.id}/anonymize`)
  await page.goto(`/pacientes/${patient.id}/ficha`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('dados ocultos')
  const sheet = page.getByRole('main')
  for (const secret of ['Clara', '98888', '529.982', 'Terço superior']) await expect(sheet).not.toContainText(secret)
  await expect(page.getByRole('img', { name: /pontos aplicados/ })).toHaveCount(0)
  await expect(page.getByLabel(/Incluir/)).toHaveCount(0)
  await expect(row(page, 'lote TX-7')).toContainText('7 U')
  await expect(row(page, 'Prócero 4 U')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Anamnese' })).toContainText('Sim: Dipirona')
})

test('as fotos só entram quando a pessoa pede', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Vera Dias')
  const photo = await syntheticPhoto(page)
  await api.upload(`/patients/${patient.id}/photos`, photo)
  await api.upload(`/patients/${patient.id}/photos`, photo, 'perfil_direito')
  await page.goto(`/pacientes/${patient.id}/ficha`)
  const photos = page.getByRole('region', { name: 'Fotos' })
  await expect(photos).toHaveCount(0)
  await page.getByLabel('Incluir as 2 fotos').check()
  await expect(photos.getByRole('img')).toHaveCount(2)
  await expect(photos).toContainText('Perfil direito')
  // imprimir espera as fotos chegarem
  expect(await photos.getByRole('img').evaluateAll((all) => all.every((img) => img.complete && img.naturalWidth > 0))).toBe(true)
  await expect(page.getByRole('button', { name: 'Imprimir ou salvar em PDF' })).toBeEnabled()
})

test('sem o CRO, a ficha avisa e o perfil se completa dali mesmo', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  await page.goto(`/pacientes/${patient.id}/ficha`)
  await page.getByRole('button', { name: 'Completar meu perfil' }).click()
  await page.getByRole('dialog', { name: 'Meu perfil' }).getByLabel('Registro no CRO').fill('CRO-SP 12345')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.locator('.sheet-sign')).toContainText('CRO-SP 12345')
  await expect(page.getByRole('button', { name: 'Completar meu perfil' })).toHaveCount(0)
})

test('paciente de outra profissional não abre', async ({ page }) => {
  await signIn(page)
  await page.goto('/pacientes/999999/ficha')
  await expect(page.getByText('Paciente não encontrado.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Voltar ao paciente' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Ver pacientes' })).toBeVisible()
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('a ficha cabe na tela e se abre pelo menu do paciente', async ({ page }) => {
    const api = await signIn(page)
    const patient = await treated(page, api)
    await page.goto(`/pacientes/${patient.id}/historico`)
    await page.getByRole('button', { name: 'Mais opções' }).click()
    await page.getByRole('link', { name: 'Ficha completa' }).click()
    await expect(page.getByRole('article', { name: today })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })
})
