// Cabeçalho da ficha: alertas clínicos à vista em qualquer etapa e o estado de cada etapa.
import { expect, test } from '@playwright/test'
import { collectPageErrors, createPatient, createPlan, saveAnamnesis, signIn } from './helpers.js'

const tab = (page, name) => page.getByRole('navigation', { name: 'Etapas do atendimento' }).getByRole('link', { name })

test('alergia e gestação ficam à vista em qualquer etapa', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api, 'Clara Nunes')
  await saveAnamnesis(api, patient, { alergias: 'Dipirona', 'gestante-lactante': 'Amamentando', fumante: '5 por dia' })

  for (const step of ['historico', 'planejamento']) {
    await page.goto(`/pacientes/${patient.id}/${step}`)
    const alerts = page.getByRole('list', { name: 'Alertas clínicos' })
    await expect(alerts.getByRole('listitem')).toHaveText([/Alergia\s*Dipirona/, /Gestante ou lactante\s*Amamentando/])
    await expect(alerts).toBeInViewport()
  }
  expect(errors).toEqual([])
})

test('sem anamnese, a ficha diz que falta preencher, e não "nenhum alerta"', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  await page.goto(`/pacientes/${patient.id}/historico`)
  const head = page.locator('.patient-head')
  await expect(head).not.toContainText('Nenhum alerta')
  await head.getByRole('link', { name: 'Anamnese não preenchida' }).click()
  await expect(page).toHaveURL(/\/anamnese$/)
})

test('as etapas mostram o que falta e mudam sem recarregar a página', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  await createPlan(api, patient, ['testa', 'botox'], ['boca', 'preenchimento'])
  await page.goto(`/pacientes/${patient.id}/anamnese`)
  await expect(tab(page, 'Anamnese')).toContainText('não preenchida')
  await expect(tab(page, 'Prontuário')).toContainText('2 termos a assinar')

  await page.getByRole('button', { name: 'Salvar anamnese' }).click()
  await expect(tab(page, 'Anamnese')).toContainText('falta assinar')
  await expect(page.locator('.patient-head')).toContainText('Nenhum alerta na anamnese')
})

test('próximo horário e última aplicação aparecem no alto da ficha', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Vera Dias')
  const plan = await createPlan(api, patient, ['testa', 'botox'])
  await api.post(`/plans/${plan.id}/apply`)
  const starts = new Date(Date.now() + 3 * 86_400_000)
  starts.setHours(9, 30, 0, 0)
  await api.post('/appointments', {
    patient_id: patient.id, starts_at: starts.toISOString(), ends_at: new Date(+starts + 1_800_000).toISOString(), kind: 'Revisão',
  })
  await page.goto(`/pacientes/${patient.id}/anamnese`)
  const facts = page.locator('.patient-facts')
  await expect(facts).toContainText('09:30')
  await expect(facts).toContainText('Revisão')
  await expect(facts).toContainText(new Date().toLocaleDateString('pt-BR'))
  await expect(facts).toContainText('Botox')
  await expect(page.locator('.patient-head').getByRole('img', { name: /Rosto com os pontos/ })).toBeVisible()
})

test('da ficha se marca o próximo horário, já com o paciente escolhido', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Vera Dias')
  await page.goto(`/pacientes/${patient.id}/historico`)
  const facts = page.locator('.patient-facts')
  await expect(facts).toContainText('Sem horário marcado')
  await facts.getByRole('button', { name: 'Agendar' }).click()
  const form = page.getByRole('dialog', { name: 'Novo agendamento' })
  await expect(form.getByText('Vera Dias')).toBeVisible()
  await expect(form.getByRole('combobox', { name: 'Paciente' })).toHaveCount(0)
  await form.getByLabel('Dia').fill('2027-03-10')
  await form.getByLabel('Início').fill('09:30')
  await form.getByRole('button', { name: 'Agendar', exact: true }).click()
  await expect(facts).toContainText('10/03, 09:30')
  await expect(page).toHaveURL(/\/historico$/)
  // o horário leva ao dia dele na agenda
  await facts.getByRole('link', { name: /10\/03, 09:30/ }).click()
  await expect(page).toHaveURL(/\/agenda\?ver=dia&dia=2027-03-10$/)
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true })

  const steps = (page) => page.getByRole('navigation', { name: 'Etapas do atendimento' })
  const noSideScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

  test('a ficha abre com as sete etapas e o que falta em cada uma; voltar da etapa devolve a ela', async ({ page }) => {
    const errors = collectPageErrors(page)
    const api = await signIn(page)
    const patient = await createPatient(api, 'Maria Aparecida de Albuquerque Vasconcelos')
    await saveAnamnesis(api, patient, { alergias: 'Dipirona' })
    await createPlan(api, patient, ['testa', 'botox'])
    await page.goto('/pacientes')
    await page.getByRole('link', { name: /Maria Aparecida/ }).click()
    await expect(page).toHaveURL(new RegExp(`/pacientes/${patient.id}$`))
    await expect(page.getByRole('list', { name: 'Alertas clínicos' })).toContainText('Dipirona')
    await expect(steps(page).getByRole('link')).toHaveText([
      /Anamnese.*Próximo passo: falta assinar/,
      /Prontuário.*1 termo a assinar/,
      /Planejamento.*por aplicar/,
      /Evolução.*nenhuma foto ainda/,
      /Resumo e Orientações/,
      /Intercorrências.*nenhuma em acompanhamento/,
      /Histórico/,
    ])
    await expect(steps(page).getByRole('link', { name: /Planejamento/ })).toBeInViewport({ ratio: 1 })
    await noSideScroll(page)

    await steps(page).getByRole('link', { name: /Prontuário/ }).click()
    await expect(page).toHaveURL(/\/prontuario$/)
    await expect(steps(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Voltar para a ficha' }).click()
    await expect(steps(page)).toBeVisible()
    await page.getByRole('button', { name: 'Voltar para pacientes' }).click()
    await expect(page).toHaveURL(/\/pacientes$/)
    expect(errors).toEqual([])
  })

  test('dentro da etapa: nome, etapa e alergia no alto, e o conteúdo já na primeira tela', async ({ page }) => {
    const api = await signIn(page)
    const patient = await createPatient(api, 'Maria Aparecida de Albuquerque Vasconcelos')
    await saveAnamnesis(api, patient, { alergias: 'Dipirona', 'gestante-lactante': 'Amamentando' })
    await page.goto(`/pacientes/${patient.id}/intercorrencias`)
    const head = page.locator('.patient-head')
    await expect(head.getByRole('heading', { name: /Maria Aparecida/ })).toBeVisible()
    await expect(head).toContainText('Intercorrências')
    await expect(head.getByRole('list', { name: 'Alertas clínicos' })).toContainText('Dipirona')
    await expect(page.getByRole('button', { name: /oclusão/i })).toBeInViewport({ ratio: 1 }) // a emergência não pode nascer cortada
    const band = await page.locator('.patient-band').boundingBox()
    expect(band.y + band.height).toBeLessThan(664 * 0.4)
    await noSideScroll(page)

    // no fim da etapa, a seguinte
    await page.getByRole('link', { name: 'Próxima etapa: Histórico' }).click()
    await expect(page).toHaveURL(/\/historico$/)
  })

  test('virar o celular de lado na entrada da ficha não leva a outra tela', async ({ page }) => {
    const api = await signIn(page)
    const patient = await createPatient(api, 'Vera Dias')
    await page.goto(`/pacientes/${patient.id}`)
    await expect(steps(page)).toBeVisible()
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(page.locator('.patient-band.narrow')).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'O que falta em cada etapa' })).toBeVisible()
    await expect(page.locator('.patient-facts'), 'uma vez só').toHaveCount(1)
    await noSideScroll(page)
    await page.setViewportSize({ width: 390, height: 664 })
    await expect(steps(page)).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/pacientes/${patient.id}$`))
  })

  test('as ações do paciente ficam no menu "Mais opções"', async ({ page }) => {
    const api = await signIn(page)
    const patient = await createPatient(api)
    await page.goto(`/pacientes/${patient.id}`)
    await expect(page.getByRole('button', { name: 'Editar dados' })).toBeHidden()
    await page.getByRole('button', { name: 'Mais opções' }).click()
    await page.getByRole('button', { name: 'Editar dados' }).click()
    await expect(page.getByRole('dialog', { name: 'Editar dados' })).toBeVisible()
  })
})
