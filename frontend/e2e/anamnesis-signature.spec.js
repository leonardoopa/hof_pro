import { expect, test } from '@playwright/test'
import { collectPageErrors, createPatient, saveAnamnesis, signIn } from './helpers.js'

async function draw(page, canvas) {
  await canvas.scrollIntoViewIfNeeded()
  const box = await canvas.boundingBox()
  await page.mouse.move(box.x + 30, box.y + 30)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 })
  await page.mouse.move(box.x + box.width - 30, box.y + 30, { steps: 6 })
  await page.mouse.up()
}

test('anamnese: paciente assina a versão salva; alterar pede assinatura nova', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api, 'Paciente Assina')
  const [question] = await api.get('/anamnesis/questions')
  await page.goto(`/pacientes/${patient.id}/anamnese`)

  const block = page.getByRole('region', { name: 'Assinatura da anamnese' })
  await expect(block).toContainText('Salve a anamnese antes de colher a assinatura')

  await page.getByRole('group', { name: question.text }).getByRole('button', { name: 'Não' }).click()
  await expect(block, 'alteração não salva também bloqueia').toContainText('Salve a anamnese')
  await page.getByRole('button', { name: 'Salvar anamnese' }).click()
  await expect(block).toContainText('Declaro que as informações desta anamnese são verdadeiras')

  const signButton = block.getByRole('button', { name: 'Assinar anamnese' })
  await block.getByRole('checkbox').check()
  await expect(signButton, 'sem desenho o botão fica desligado').toBeDisabled()
  await draw(page, block.locator('canvas'))
  await signButton.click()

  await expect(block).toContainText('Assinada pelo paciente')
  await expect(block).toContainText('Paciente Assina')
  await expect(block.getByRole('img', { name: 'Assinatura de Paciente Assina' })).toBeVisible()
  await expect(block).toContainText(/Assinado em \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}(?!:)/)
  // O código aparece curto, com o inteiro no title, e sem nome técnico.
  await expect(block.locator('code')).toHaveText(/^[0-9a-f]{12}$/)
  await expect(block.locator('code')).toHaveAttribute('title', /^[0-9a-f]{64}$/)
  await expect(block).not.toContainText(/sha/i)
  await expect(page.locator('details.version').first()).toContainText('Assinada')

  // Nova versão: a assinatura anterior fica na versão 1, e a atual pede assinatura de novo.
  await page.getByRole('group', { name: question.text }).getByRole('button', { name: 'Sim' }).click()
  await page.getByLabel(`${question.text} — ${question.detail_prompt}`).fill('Alergia a lidocaína')
  await page.getByRole('button', { name: 'Salvar anamnese' }).click()
  await expect(block.getByRole('button', { name: 'Assinar anamnese' })).toBeVisible()
  await expect(page.locator('details.version').first()).toContainText('Sem assinatura')
  await expect(page.locator('details.version').nth(1)).toContainText('Assinada')
  expect(errors).toEqual([])
})

test('anamnese assinada com os dados ocultos: nem o nome nem a letra do paciente aparecem', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Clara Nunes')
  await saveAnamnesis(api, patient)
  await page.goto(`/pacientes/${patient.id}/anamnese`)
  const block = page.getByRole('region', { name: 'Assinatura da anamnese' })
  await block.getByRole('checkbox').check()
  await draw(page, block.locator('canvas'))
  await block.getByRole('button', { name: 'Assinar anamnese' }).click()
  await expect(block.getByRole('img', { name: 'Assinatura de Clara Nunes' })).toBeVisible()

  await api.post(`/patients/${patient.id}/anonymize`)
  await page.reload()
  await expect(block).toContainText('Assinada pelo paciente')
  await expect(block).toContainText('Nome oculto')
  await expect(block.getByRole('img')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText('Clara Nunes')

  // Mostrar com a tela aberta traz o nome e a letra de volta, sem perder o que estava sendo escrito.
  const notes = page.getByRole('textbox', { name: 'Observações gerais' })
  await notes.fill('Prefere horários de manhã')
  await page.getByRole('button', { name: 'Mostrar dados' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clara Nunes')
  await expect(notes).toHaveValue('Prefere horários de manhã')
  await notes.fill('')
  await expect(block).toContainText('Clara Nunes')
  await expect(block.getByRole('img', { name: 'Assinatura de Clara Nunes' })).toBeVisible()
})

test('o que falta na anamnese leva até lá: a pergunta sem resposta, a descrição vazia, a assinatura', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  const api = await signIn(page)
  const patient = await createPatient(api)
  await page.goto(`/pacientes/${patient.id}/anamnese`)
  const bar = page.locator('.save-bar')
  const questions = page.getByRole('region', { name: 'Saúde' }).getByRole('group')
  const yes = (index) => questions.nth(index).getByRole('button', { name: 'Sim' })

  await bar.getByRole('button', { name: 'Faltam 15 perguntas de saúde.' }).click()
  await expect(yes(0)).toBeFocused()
  await expect(yes(0)).toBeInViewport({ ratio: 1 })
  await questions.nth(0).getByRole('button', { name: 'Não' }).click()
  await yes(1).click()
  await page.evaluate(() => window.scrollTo(0, 0))
  await bar.getByRole('button', { name: 'Falta descrever 1 resposta “Sim”.' }).click()
  await expect(page.getByText('Descreva a resposta.')).toBeInViewport()
  await page.keyboard.type('Dipirona')
  await bar.getByRole('button', { name: 'Faltam 13 perguntas de saúde.' }).click()
  await expect(yes(2)).toBeFocused()

  await saveAnamnesis(api, patient)
  await page.reload()
  await bar.getByRole('button', { name: 'Falta a assinatura do paciente.' }).click()
  await expect(page.getByRole('heading', { name: 'Assinatura do paciente' })).toBeInViewport()
})
