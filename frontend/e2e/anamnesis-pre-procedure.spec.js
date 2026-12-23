import { expect, test } from '@playwright/test'
import { collectPageErrors, createPatient, signIn } from './helpers.js'

test('anamnese: avaliação pré-procedimento salva, volta ao recarregar, entra no histórico e é assinada', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api, 'Paciente Avalia')
  await page.goto(`/pacientes/${patient.id}/anamnese`)

  const section = page.getByRole('region', { name: 'Avaliação pré-procedimento' })
  const complaint = section.getByRole('textbox', { name: 'Qual a sua queixa principal?' })
  const improve = section.getByRole('group', { name: 'O que você gostaria de melhorar?' })
  const result = section.getByRole('group', { name: 'Qual resultado você deseja?' })
  const before = section.getByRole('group', { name: 'Já realizou algum tratamento estético anteriormente?' })
  const save = page.getByRole('button', { name: 'Salvar anamnese' })

  await complaint.fill('Sulco marcado')
  await before.getByRole('button', { name: 'Sim' }).click()
  await section.getByRole('textbox', { name: /Se sim, qual\?/ }).fill('Toxina em 2025')
  await improve.getByRole('checkbox', { name: 'Volume' }).check()
  await improve.getByRole('checkbox', { name: 'Contorno' }).check()
  await result.getByRole('radio', { name: 'Muito natural' }).check()
  await save.click()
  await expect(page.getByText(/^Versão 1, salva em/)).toBeVisible()

  await page.reload()
  await expect(complaint).toHaveValue('Sulco marcado')
  await expect(section.getByRole('textbox', { name: /Se sim, qual\?/ })).toHaveValue('Toxina em 2025')
  await expect(improve.getByRole('checkbox', { name: 'Volume' })).toBeChecked()
  await expect(improve.getByRole('checkbox', { name: 'Hidratação' })).not.toBeChecked()
  await expect(result.getByRole('radio', { name: 'Muito natural' })).toBeChecked()
  await expect(section.getByText('Sem resposta')).toHaveCount(1) // só "expectativas" ficou em branco

  const latest = page.locator('details.version').first()
  await latest.locator('summary').click()
  for (const text of ['Sulco marcado', 'Sim: Toxina em 2025', 'Volume, Contorno', 'Muito natural']) {
    await expect(latest).toContainText(text)
  }

  // Escolha única pode ser desfeita: a pergunta é opcional.
  await result.getByRole('button', { name: 'Limpar escolha' }).click()
  await expect(result.getByRole('radio', { name: 'Muito natural' })).not.toBeChecked()
  await save.click()
  await expect(page.getByText(/^Versão 2, salva em/)).toBeVisible()

  const block = page.getByRole('region', { name: 'Assinatura da anamnese' })
  await block.getByRole('checkbox').check()
  const canvas = block.locator('canvas')
  await canvas.scrollIntoViewIfNeeded()
  const box = await canvas.boundingBox()
  await page.mouse.move(box.x + 30, box.y + 30)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 30, box.y + box.height - 30, { steps: 8 })
  await page.mouse.up()
  await block.getByRole('button', { name: 'Assinar anamnese' }).click()
  await expect(block).toContainText('Assinada pelo paciente')
  expect(errors).toEqual([])
})
