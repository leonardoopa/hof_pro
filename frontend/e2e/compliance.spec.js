// Pendências: o que falta fechar no prontuário, em uma frase e por prioridade, com o nome de cada paciente uma vez só.
import { expect, test } from '@playwright/test'
import { collectPageErrors, createPatient, createPlan, saveAnamnesis, signIn } from './helpers.js'

const group = (page, name) => page.getByRole('region', { name })
const items = (page, name) => group(page, name).locator('.compliance-item')

/** Plano aplicado sem lote, sem anamnese e sem termo: duas pendências altas e uma média. */
async function treated(api, name) {
  const patient = await createPatient(api, name)
  const plan = await createPlan(api, patient, ['testa', 'botox'])
  await api.post(`/plans/${plan.id}/apply`)
  return patient
}

test('a frase soma as pendências, e cada seção diz quando resolver e para onde ir', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const clara = await treated(api, 'Clara Nunes')
  const vera = await createPatient(api, 'Vera Dias')
  await createPlan(api, vera, ['boca', 'preenchimento']) // só rascunho: a anamnese que falta é média
  await page.goto('/pendencias')
  await expect(page.getByText('2 pendências de prioridade alta e 2 médias.')).toBeVisible()

  const high = group(page, 'Prioridade alta')
  await expect(high).toContainText('Resolva antes do próximo atendimento.')
  await expect(items(page, 'Prioridade alta')).toHaveCount(1) // as duas da Clara ficam juntas
  await expect(high.getByText('Clara Nunes', { exact: true })).toHaveCount(1)
  await expect(high).toContainText('Paciente com plano e sem anamnese salva.')
  await expect(high).toContainText('Procedimento aplicado sem termo de consentimento assinado: Toxina botulínica.')
  await expect(items(page, 'Prioridade média')).toHaveText([/Clara Nunes.*1 ponto aplicado sem lote.*Abrir planejamento/, /Vera Dias.*Abrir anamnese/])
  await expect(group(page, 'Prioridade baixa')).toHaveCount(0) // seção sem nada não aparece

  await saveAnamnesis(api, clara)
  await page.getByRole('button', { name: 'Atualizar' }).click()
  await expect(page.getByText('1 pendência de prioridade alta e 2 médias.')).toBeVisible()
  const go = high.getByRole('link', { name: 'Abrir prontuário de Clara Nunes' })
  await expect(go).toHaveText('Abrir prontuário')
  await go.click()
  await expect(page).toHaveURL(new RegExp(`/pacientes/${clara.id}/prontuario$`))
  expect(errors).toEqual([])
})

test('dados ocultos: cada paciente continua separado, e o nome não aparece', async ({ page }) => {
  const api = await signIn(page)
  for (const name of ['Maria Sigilosa', 'Joana Sigilosa']) {
    const patient = await treated(api, name)
    await api.post(`/patients/${patient.id}/anonymize`)
  }
  await page.goto('/pendencias')
  await expect(page.getByText('4 pendências de prioridade alta e 2 médias.')).toBeVisible()
  await expect(items(page, 'Prioridade alta')).toHaveText([/Dados ocultos/, /Dados ocultos/])
  await expect(page.locator('main')).not.toContainText('Sigilosa')
})

test('tudo em dia tem mensagem própria', async ({ page }) => {
  await signIn(page)
  await page.goto('/pendencias')
  await expect(page.getByText('Tudo em dia!')).toBeVisible()
  await expect(page.getByText('Anamneses, termos, lotes e intercorrências dos seus pacientes estão em ordem.')).toBeVisible()
  await expect(page.locator('.compliance-item')).toHaveCount(0)
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('nada rola de lado e todo botão tem 44 px', async ({ page }) => {
    const api = await signIn(page)
    await treated(api, 'Maria Aparecida de Albuquerque Vasconcelos Figueiredo')
    await page.goto('/pendencias')
    await expect(items(page, 'Prioridade alta')).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    const small = await page.locator('main :is(a, button)').evaluateAll((all) =>
      all.map((el) => [el.textContent.trim() || el.ariaLabel, el.getBoundingClientRect()]).filter(([, box]) => box.height < 44 || box.width < 44).map(([name]) => name),
    )
    expect(small).toEqual([])
  })
})
