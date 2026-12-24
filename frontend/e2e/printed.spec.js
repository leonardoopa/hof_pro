import { expect, test } from '@playwright/test'
import { createPatient, createPlan, signIn, signTerm } from './helpers'

const loadedFonts = (page) =>
  page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')).sort()
  })

test('documentos impressos abrem com as letras do app', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Clara Nunes')
  await createPlan(api, patient, ['testa', 'botox'])
  await signTerm(page, api, patient, 'botox')
  await page.goto(`/pacientes/${patient.id}/prontuario`)
  for (const [button, title] of [['Imprimir', /Toxina botulínica/], ['Cartão de rastreabilidade', 'Cartão de rastreabilidade']]) {
    const [opened] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: button }).first().click()])
    await expect(opened.getByRole('heading', { level: 1 })).toHaveText(title)
    expect(await loadedFonts(opened)).toEqual(['Figtree', 'Jost'])
    await opened.close()
  }
})
