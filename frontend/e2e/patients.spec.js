// Pacientes: quantos são, quem falta, e a busca que não acha ninguém mas leva adiante.
import { expect, test } from '@playwright/test'
import { PHONE, collectPageErrors, createPatient, expectAtThumb, saveAnamnesis, signIn } from './helpers.js'

const search = (page) => page.getByRole('textbox', { name: 'Buscar paciente' })
const person = (page, name) => page.getByRole('link', { name: new RegExp(name) })

test('a frase do alto diz quantos são e quantos estão sem anamnese', async ({ page }) => {
  const api = await signIn(page)
  await saveAnamnesis(api, await createPatient(api, 'Ana Prado'))
  await createPatient(api, 'Bruna Reis')
  await page.goto('/pacientes')
  await expect(page.getByText('2 pacientes, 1 sem anamnese.')).toBeVisible()
  await search(page).fill('bru')
  await expect(page.getByText('1 paciente encontrado.')).toBeVisible()
  await expect(person(page, 'Ana Prado')).toHaveCount(0)
})

test('quem a busca não acha é cadastrado a partir do que foi digitado', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  await createPatient(api, 'Ana Prado')
  await page.goto('/pacientes')
  await search(page).fill('Clara Nunes')
  await expect(page.getByText('Nenhum paciente com “Clara Nunes”.')).toBeVisible()
  await page.getByRole('button', { name: 'Cadastrar Clara Nunes' }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo paciente' })
  await expect(dialog.getByLabel('Nome completo')).toHaveValue('Clara Nunes')
  await expect(dialog.getByText('Só o nome é obrigatório.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Cadastrar' }).click()
  await expect(page).toHaveURL(/\/pacientes\/\d+\/anamnese$/)
  await expect(page.getByRole('heading', { name: 'Clara Nunes' })).toBeVisible()
  expect(errors).toEqual([])
})

test('telefone que ninguém tem abre o cadastro com ele preenchido', async ({ page }) => {
  await signIn(page).then((api) => createPatient(api, 'Ana Prado'))
  await page.goto('/pacientes')
  await search(page).fill('(11) 98888-7777')
  await page.getByRole('button', { name: 'Cadastrar (11) 98888-7777' }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo paciente' })
  await expect(dialog.getByLabel('Telefone')).toHaveValue('(11) 98888-7777')
  await expect(dialog.getByLabel('Nome completo')).toHaveValue('')
})

test('CPF que ninguém tem abre o cadastro no campo do CPF, e não no telefone', async ({ page }) => {
  await signIn(page).then((api) => createPatient(api, 'Ana Prado'))
  await page.goto('/pacientes')
  await search(page).fill('52998224725')
  await page.getByRole('button', { name: 'Cadastrar 52998224725' }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo paciente' })
  await expect(dialog.getByLabel('CPF')).toHaveValue('529.982.247-25')
  await expect(dialog.getByLabel('Telefone')).toHaveValue('')
})

test('sem ninguém entre os ativos, a mesma busca vale para os arquivados', async ({ page }) => {
  const api = await signIn(page)
  await createPatient(api, 'Ana Prado')
  const rita = await createPatient(api, 'Rita Lopes')
  await api.post(`/patients/${rita.id}/archive`)
  await page.goto('/pacientes')
  await search(page).fill('Rita')
  await expect(page.getByText('Nenhum paciente com “Rita”.')).toBeVisible()
  await page.getByRole('button', { name: 'Procurar nos arquivados' }).click()
  await expect(person(page, 'Rita Lopes')).toBeVisible()
  await expect(search(page)).toHaveValue('Rita')
  await page.getByRole('button', { name: 'Ver pacientes ativos' }).click()
  await expect(page.getByText('Nenhum paciente com “Rita”.')).toBeVisible()
})

test('limpar a busca que não achou ninguém não mostra os primeiros passos a quem já tem pacientes', async ({ page }) => {
  const api = await signIn(page)
  await createPatient(api, 'Ana Prado')
  await page.goto('/pacientes')
  await search(page).fill('zzz')
  await expect(page.getByText('Nenhum paciente com “zzz”.')).toBeVisible()
  await page.route('**/api/patients*', async (route) => {
    await new Promise((done) => setTimeout(done, 400))
    await route.continue()
  })
  await search(page).fill('')
  expect(await page.getByRole('heading', { name: 'Primeiros passos' }).count(), 'enquanto a lista não chega').toBe(0)
  await expect(person(page, 'Ana Prado')).toBeVisible()
})

test('resposta atrasada de uma busca antiga não troca o resultado da atual', async ({ page }) => {
  const api = await signIn(page)
  for (const name of ['Ana Prado', 'Antônio Reis']) await createPatient(api, name)
  await page.goto('/pacientes')
  await expect(person(page, 'Antônio Reis')).toBeVisible()
  let late
  await page.route(/\/api\/patients\?.*q=an(&|$)/, async (route) => {
    await new Promise((done) => (late = done))
    await route.continue()
  })
  await search(page).fill('an')
  await expect.poll(() => Boolean(late)).toBe(true)
  await search(page).fill('ana')
  await expect(page.getByText('1 paciente encontrado.')).toBeVisible()
  const answer = page.waitForResponse(/q=an(&|$)/)
  late()
  await (await answer).finished()
  await expect(person(page, 'Ana Prado')).toBeVisible()
  expect(await person(page, 'Antônio Reis').count()).toBe(0)
  await expect(page.getByText('1 paciente encontrado.')).toBeVisible()
})

test.describe('celular', () => {
  test.use(PHONE)

  test('conta nova: um "Novo paciente" só, em destaque nos primeiros passos', async ({ page }) => {
    await signIn(page)
    await page.goto('/pacientes')
    await expect(page.getByRole('heading', { name: 'Primeiros passos' })).toBeVisible()
    const add = page.getByRole('button', { name: 'Novo paciente' })
    await expect(add).toHaveCount(1)
    await expect(add).toBeInViewport({ ratio: 1 })
    await expect(add).toHaveClass(/primary/)
    await expect(page.locator('.main .btn.primary')).toHaveCount(1)
    await expect(page.getByRole('listitem').filter({ has: add }), 'é o primeiro passo').toHaveText(/Cadastrar paciente/)
    await expect(page.locator('.onboarding-steps li').first()).toContainText('Cadastrar paciente')
    await add.click()
    await expect(page.getByRole('dialog', { name: 'Novo paciente' })).toBeVisible()
  })

  test('a lista começa alto, cadastrar fica no polegar e os arquivados vão para o fim', async ({ page }) => {
    const errors = collectPageErrors(page)
    const api = await signIn(page)
    for (const name of ['Ana Prado', 'Bruna Reis', 'Clara Nunes']) await createPatient(api, name)
    await page.goto('/pacientes')
    expect((await person(page, 'Ana Prado').boundingBox()).y, 'primeira linha').toBeLessThan(250)
    await expectAtThumb(page, page.getByRole('button', { name: 'Novo paciente' }))

    const archived = page.getByRole('button', { name: 'Ver arquivados' })
    const last = await person(page, 'Clara Nunes').boundingBox()
    expect((await archived.boundingBox()).y, 'depois do último').toBeGreaterThanOrEqual(last.y + last.height)
    await archived.click()
    await expect(page.getByText('Nenhum paciente arquivado.')).toBeVisible()
    await page.getByRole('button', { name: 'Ver pacientes ativos' }).click()
    await expect(person(page, 'Ana Prado')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
  })

  test('com todos arquivados, ainda se chega a eles', async ({ page }) => {
    const api = await signIn(page)
    const rita = await createPatient(api, 'Rita Lopes')
    await api.post(`/patients/${rita.id}/archive`)
    await page.goto('/pacientes')
    await page.getByRole('button', { name: 'Ver arquivados' }).click()
    await expect(person(page, 'Rita Lopes')).toBeVisible()
  })

  test('com muita gente, o último da lista não fica atrás do botão', async ({ page }) => {
    const api = await signIn(page)
    for (let i = 0; i < 9; i++) await createPatient(api, `Ana ${i} Prado`)
    await page.goto('/pacientes')
    await expect(person(page, 'Ana 8 Prado')).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const add = await page.getByRole('button', { name: 'Novo paciente' }).boundingBox()
    const end = await page.getByRole('button', { name: 'Ver arquivados' }).boundingBox()
    expect(end.y + end.height).toBeLessThanOrEqual(add.y)
  })
})
