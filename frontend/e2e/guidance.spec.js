// Resumo e orientações: a folha que o paciente leva para casa.
import { expect, test } from '@playwright/test'
import { book, collectPageErrors, createPatient, createPlan, signIn, stopClock } from './helpers.js'

test.use({ timezoneId: 'America/Sao_Paulo' })

const sheet = (page) => page.locator('.sheet')
const planOf = (api, patient, body) =>
  api.post(`/patients/${patient.id}/plans`, {
    title: 'Terço superior',
    points: [
      { region: 'testa', treatment: 'botox', x: 0.5, y: 0.3, amount: 4 },
      { region: 'glabela', treatment: 'botox', x: 0.5, y: 0.4, amount: 5 },
      { region: 'malar', treatment: 'preenchimento', x: 0.3, y: 0.55, amount: 0.8 },
    ],
    ...body,
  })

test('a folha diz o que foi feito, os cuidados e quando procurar o consultório', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  await api.patch('/auth/me', { full_name: 'Dra. Rita Alves', professional_title: 'Cirurgiã-Dentista', license_number: 'CRO-SP 12345' })
  const at = await stopClock(page, api)
  const patient = await createPatient(api, 'Clara Nunes')
  const plan = await planOf(api, patient, { notes: 'Começar pela testa.' })
  await api.post(`/plans/${plan.id}/apply`)
  await book(api, at('14:30', 15), { patient_id: patient.id, kind: 'Revisão' })
  await page.goto(`/pacientes/${patient.id}/resumo`)

  await expect(page.getByRole('heading', { level: 2, name: 'Resumo e orientações pós-procedimento' })).toBeVisible()
  await expect(sheet(page)).toContainText('Clara Nunes')
  await expect(sheet(page)).toContainText('Aplicado em')
  const next = at('14:30', 15).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' })
  await expect(sheet(page)).toContainText(`${next}, às 14:30`)
  await expect(sheet(page).getByRole('img', { name: '3 pontos aplicados' })).toBeVisible()
  await expect(page.locator('.sheet-by')).toContainText('CRO-SP 12345')
  await expect(page.locator('.sheet-sign')).toContainText('Dra. Rita Alves')

  await expect(page.getByRole('row').filter({ hasText: 'Botox' })).toContainText('Testa e Glabela')
  await expect(page.getByRole('row').filter({ hasText: 'Preenchimento' })).toContainText('0,8 ml')
  await expect(sheet(page)).toContainText('Começar pela testa.')

  // os avisos saem das listas de cuidados e ficam juntos
  const warning = page.getByRole('region', { name: 'Quando procurar o consultório' })
  await expect(warning).toContainText('Procure atendimento imediatamente se houver dor intensa')
  await expect(warning).toContainText('queda de pálpebra')
  const care = page.getByRole('region', { name: 'Após preenchimento' })
  await expect(care).toContainText('Evite massagear')
  await expect(care).not.toContainText('Procure atendimento')
  await expect(sheet(page)).not.toContainText('·')
  expect(errors).toEqual([])
})

test('impressa sai só a folha, em cores claras, e o arquivo leva o nome do paciente', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Clara Nunes')
  await createPlan(api, patient, ['testa', 'botox'])
  await page.addInitScript(() => {
    localStorage.setItem('hofpro.theme', 'dark')
    window.print = () => {
      window.dispatchEvent(new Event('beforeprint'))
      window.printedAs = document.title
      window.dispatchEvent(new Event('afterprint'))
    }
  })
  await page.goto(`/pacientes/${patient.id}/resumo`)
  await expect(sheet(page)).toContainText('Planejado em')
  const print = page.getByRole('button', { name: 'Imprimir ou salvar em PDF' })
  const title = await page.title()
  await print.click()
  expect(await page.evaluate(() => window.printedAs)).toBe('Orientações para Clara Nunes')
  await expect(page).toHaveTitle(title)

  await page.emulateMedia({ media: 'print' })
  for (const screenOnly of [print, page.locator('.patient-band'), page.locator('.rail')]) await expect(screenOnly).toBeHidden()
  await expect(sheet(page).getByRole('heading', { level: 2 }).first()).toHaveCSS('color', 'rgb(42, 34, 54)')
})

test('com mais de um plano, a folha é a do plano escolhido', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  await planOf(api, patient, { title: 'Primeiro' })
  await planOf(api, patient, { title: 'Segundo', points: [{ region: 'boca', treatment: 'skinbooster', x: 0.5, y: 0.7, amount: 1 }] })
  await page.goto(`/pacientes/${patient.id}/resumo`)
  await expect(page.getByRole('region', { name: 'Após skinbooster' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Plano' }).selectOption({ index: 1 })
  await expect(page.getByRole('region', { name: 'Após preenchimento' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Após skinbooster' })).toHaveCount(0)
})

test('com os dados ocultos ficam os cuidados e saem o rosto e o texto livre', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Clara Nunes')
  await planOf(api, patient, { title: 'Noivado da Clara', notes: 'Casa em junho' })
  await api.post(`/patients/${patient.id}/anonymize`)
  await page.goto(`/pacientes/${patient.id}/resumo`)
  await expect(page.getByRole('region', { name: 'Após preenchimento' })).toBeVisible()
  await expect(sheet(page).getByRole('img', { name: /pontos/ })).toHaveCount(0)
  for (const secret of ['Clara', 'junho']) await expect(sheet(page)).not.toContainText(secret)
})

test('sem plano, a tela leva ao planejamento', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  await page.goto(`/pacientes/${patient.id}/resumo`)
  await page.getByRole('link', { name: 'Ir para o planejamento' }).click()
  await expect(page).toHaveURL(`/pacientes/${patient.id}/planejamento`)
})

test('tratamento sem texto cadastrado: a tela avisa, o papel não', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  await createPlan(api, patient, ['testa', 'outro'])
  await page.goto(`/pacientes/${patient.id}/resumo`)
  const notice = page.getByText('Ainda não há orientações cadastradas para Outro')
  await expect(notice).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await expect(notice).toBeHidden()
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('a folha cabe na tela', async ({ page }) => {
    const api = await signIn(page)
    const patient = await createPatient(api, 'Maria Aparecida de Albuquerque Cavalcanti')
    await planOf(api, patient, {})
    await page.goto(`/pacientes/${patient.id}/resumo`)
    await expect(page.getByRole('region', { name: 'Quando procurar o consultório' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })
})
