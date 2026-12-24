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

/** Pergunta de saúde: o texto, o grupo Sim/Não e a descrição que abre com "Sim". */
async function question(page, api, key) {
  const { text, detail_prompt } = (await api.get('/anamnesis/questions')).find((q) => q.key === key)
  return {
    text: page.getByText(text, { exact: true }),
    group: page.getByRole('group', { name: text }),
    detail: page.getByLabel(`${text} — ${detail_prompt}`),
  }
}

test('no computador, Sim e Não ficam na linha da pergunta e a descrição só abre com "Sim"', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api)
  const { text, group, detail } = await question(page, api, 'alergias')
  await page.goto(`/pacientes/${patient.id}/anamnese`)
  await expect(page.getByRole('region', { name: 'Saúde' })).toContainText('15 perguntas a responder.')

  await group.scrollIntoViewIfNeeded()
  const middle = ({ y, height }) => y + height / 2
  const [asked, answer] = [await text.boundingBox(), await group.boundingBox()]
  expect(Math.abs(middle(asked) - middle(answer))).toBeLessThan(6)
  expect(answer.x).toBeGreaterThan(asked.x + asked.width - 1)
  await expect(detail).toHaveCount(0)
  await group.getByRole('button', { name: 'Sim' }).click()
  await expect(detail).toBeVisible()
  const opened = await group.boundingBox()
  expect((await detail.boundingBox()).y).toBeGreaterThan(opened.y + opened.height - 1)
  await group.getByRole('button', { name: 'Não' }).click()
  await expect(detail).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Saúde' })).toContainText('1 de 15 respondidas, faltam 14.')

  // Em tela larga a barra de salvar vai de ponta a ponta e o botão continua na coluna das respostas.
  await page.setViewportSize({ width: 1920, height: 1080 })
  const right = async (locator) => {
    const box = await locator.boundingBox()
    return Math.round(box.x + box.width)
  }
  expect(await right(page.locator('.save-bar'))).toBe(await right(page.getByRole('main')))
  expect(await right(page.getByRole('button', { name: 'Salvar anamnese' }))).toBe(await right(group))
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a anamnese empilha, com alvos de 44 px, e o botão de salvar acompanha a rolagem', async ({ page }) => {
    const api = await signIn(page)
    const patient = await createPatient(api)
    const { text, group } = await question(page, api, 'fumante')
    await page.goto(`/pacientes/${patient.id}/anamnese`)
    await group.scrollIntoViewIfNeeded()
    const [asked, answer] = [await text.boundingBox(), await group.boundingBox()]
    expect(answer.y).toBeGreaterThan(asked.y + asked.height - 1)

    const save = page.getByRole('button', { name: 'Salvar anamnese' })
    await expect(save).toBeInViewport({ ratio: 1 })
    const tabs = await page.locator('.tabbar').boundingBox()
    const button = await save.boundingBox()
    expect(button.y + button.height, 'o botão fica acima da barra de baixo').toBeLessThanOrEqual(tabs.y)

    const small = await page.locator('.anamnesis').locator('button, label:has(input[type=checkbox], input[type=radio])').evaluateAll((all) =>
      all.filter((el) => el.offsetHeight < 44).map((el) => el.textContent),
    )
    expect(small).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })
})
