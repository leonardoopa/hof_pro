// Planejamento no celular, com as barras do navegador à vista: tudo do ponto na mesma tela que o rosto, e o próximo passo à mão.
import { expect, test } from '@playwright/test'
import { PHONE, collectPageErrors, createPatient, createPlan, holdRequests, saveAnamnesis, signIn } from './helpers.js'

test.use(PHONE)

const TREATMENTS = ['Botox', 'Preenchimento', 'Bioestimulador', 'Skinbooster', 'Outro']
const card = (page) => page.locator('.hud-card')
const main = (page) => page.locator('.planner-bar > .btn.primary')
const toast = (page) => page.locator('.toast')

/** Espera a rolagem e as animações pararem: tocar antes pega o rosto no meio do caminho. */
const still = (page) =>
  expect
    .poll(() =>
      page.evaluate(async () => {
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
        const y = scrollY
        await frame()
        await frame()
        return scrollY === y && document.getAnimations().every((a) => a.playState !== 'running')
      }),
    )
    .toBe(true)

async function tap(page, fx, fy) {
  await still(page)
  const stage = await page.locator('.stage').boundingBox()
  await page.locator('.stage').click({ position: { x: stage.width * fx, y: stage.height * fy } })
  await still(page)
}

/** Paciente com anamnese, na tela de planejamento, com a testa ampliada e um ponto marcado. */
async function firstPoint(page) {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await createPatient(api, 'Clara Nunes')
  await saveAnamnesis(api, patient)
  await page.goto(`/pacientes/${patient.id}/planejamento`)
  await tap(page, 0.5, 0.33)
  await expect(page.locator('.stage-toolbar strong')).toHaveText('Testa')
  await tap(page, 0.5, 0.5)
  await expect(page.locator('.pt')).toHaveCount(1)
  return { errors, api, patient }
}

/** Acima da barra de baixo e abaixo da barra do plano, inteiro. */
async function expectOnScreen(page, locator, name) {
  const box = await locator.boundingBox()
  const [bar, tabs] = [await page.locator('.planner-bar').boundingBox(), await page.locator('.tabbar').boundingBox()]
  expect(box.y, `${name}: alto`).toBeGreaterThanOrEqual(bar.y + bar.height - 1)
  expect(box.y + box.height, `${name}: pé`).toBeLessThanOrEqual(tabs.y + 1)
}

test('ponto marcado: o rosto e os cinco tratamentos cabem na mesma tela', async ({ page }) => {
  const { errors } = await firstPoint(page)
  await expect(page.getByText('Qual tratamento neste ponto?')).toBeVisible()
  await expectOnScreen(page, page.locator('.stage'), 'rosto')
  for (const name of TREATMENTS) {
    const button = card(page).getByRole('button', { name: new RegExp(`^${name}`) })
    await expectOnScreen(page, button, name)
    const { cut, height } = await button.evaluate((el) => ({ cut: el.scrollWidth - el.clientWidth, height: el.offsetHeight }))
    expect(cut, `${name}: texto inteiro`).toBeLessThanOrEqual(0)
    expect(height, `${name}: altura`).toBeGreaterThanOrEqual(44)
  }
  expect(errors).toEqual([])
})

test('ponto escolhido: o nome aparece inteiro, com quantidade e tratamento à vista', async ({ page }) => {
  await firstPoint(page)
  await card(page).getByRole('button', { name: /^Botox/ }).click()
  await still(page)
  const name = card(page).locator('.hud-point-name')
  await expect(name).toContainText('Ponto 1')
  await expect(name).toContainText('Botox')
  expect(await name.evaluate((el) => [el, ...el.children].map((part) => part.scrollWidth - part.clientWidth))).toEqual([0, 0])
  await expectOnScreen(page, card(page), 'painel do ponto')
})

test('salvo, a tela diz o que falta e leva até lá', async ({ page }) => {
  await firstPoint(page)
  await card(page).getByRole('button', { name: /^Botox/ }).click()
  await page.getByRole('button', { name: 'Salvar plano' }).click()
  await expect(toast(page)).toContainText('Plano salvo. Falta assinar 1 termo.')
  await toast(page).getByRole('button', { name: 'Ir para termos' }).click()
  await expect(page).toHaveURL(/\/prontuario$/)
  await expect(page.getByRole('heading', { name: 'Termos do procedimento' })).toBeVisible()
})

test('o botão da barra é sempre o próximo passo do plano', async ({ page }) => {
  const { errors } = await firstPoint(page)
  await card(page).getByRole('button', { name: /^Botox/ }).click()
  await expect(main(page)).toHaveText('Salvar plano')
  await main(page).click()
  await expect(toast(page)).toContainText('Plano salvo')
  await expect(main(page)).toHaveText('Marcar como aplicado')
  await expect(main(page)).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.planner-status')).toContainText(/Salvo hoje às \d\d:\d\d/)

  // mexer no plano devolve o salvar; aplicado, começa outro
  await card(page).getByRole('button', { name: 'Aumentar o ponto selecionado' }).click()
  await expect(main(page)).toHaveText('Salvar plano')
  await main(page).click()
  await main(page).click()
  const dialog = page.getByRole('dialog', { name: 'Marcar como aplicado' })
  await dialog.getByRole('button', { name: 'Marcar como aplicado' }).click()
  await expect(main(page)).toHaveText('Novo plano')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})

test.describe('mexer no plano enquanto o servidor responde', () => {
  const plus = (page) => card(page).getByRole('button', { name: 'Aumentar o ponto selecionado' })
  const status = (page) => page.locator('.planner-status')
  const savedDose = async (api, patient) => {
    const [{ id }] = await api.get(`/patients/${patient.id}/plans`)
    return (await api.get(`/plans/${id}`)).points[0].amount
  }

  test('dose mudada durante o "Salvando…" continua por salvar', async ({ page }) => {
    const { api, patient } = await firstPoint(page)
    await card(page).getByRole('button', { name: /^Botox/ }).click()
    const save = await holdRequests(page, 'POST', `**/api/patients/${patient.id}/plans`)
    await main(page).click()
    await expect(main(page)).toHaveText('Salvando…')
    await plus(page).click()
    save.release()
    await expect(toast(page)).toContainText('Plano salvo')
    await expect(main(page)).toHaveText('Salvar plano')
    await expect(status(page)).toHaveText('Alterações não salvas')
    const before = await savedDose(api, patient)

    await main(page).click()
    await expect(main(page)).toHaveText('Marcar como aplicado')
    expect(await savedDose(api, patient)).toBeGreaterThan(before)
  })

  test('dose mudada enquanto os avisos carregam: não aplica a dose antiga, pede para salvar', async ({ page }) => {
    await firstPoint(page)
    await card(page).getByRole('button', { name: /^Botox/ }).click()
    await main(page).click()
    await expect(main(page)).toHaveText('Marcar como aplicado')
    const check = await holdRequests(page, 'GET', '**/api/plans/*/apply-check')
    await main(page).click()
    await expect.poll(check.held).toBe(true)
    await plus(page).click()
    check.release()
    await expect(toast(page)).toContainText('O plano mudou. Salve antes de marcar como aplicado.')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(main(page)).toHaveText('Salvar plano')
  })
})

test('plano guardado sem nenhuma dose não convida a aplicar', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Vera Dias')
  await createPlan(api, patient)
  await page.goto(`/pacientes/${patient.id}/planejamento`)
  await expect(main(page)).toHaveText('Salvar plano')
})

test('plano de antes, salvo e sem mudança, já abre com o próximo passo', async ({ page }) => {
  const api = await signIn(page)
  const patient = await createPatient(api, 'Vera Dias')
  await createPlan(api, patient, ['testa', 'botox'])
  await page.goto(`/pacientes/${patient.id}/planejamento`)
  await expect(main(page)).toHaveText('Marcar como aplicado')
  await page.getByRole('button', { name: 'Mais opções do plano' }).click()
  await expect(page.getByRole('button', { name: 'Gerar orçamento' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Marcar como aplicado' }), 'só na barra').toHaveCount(1)
})
