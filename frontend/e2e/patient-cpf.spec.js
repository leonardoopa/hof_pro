import { expect, test } from '@playwright/test'
import { collectPageErrors, createPatient, signIn } from './helpers.js'

// CPFs gerados só para teste (dígitos verificadores válidos, de ninguém).
const CPF = '52998224725'
const OUTRO_CPF = '52601815906'

test('paciente: cadastro com CPF válido mostra formatado; CPF inválido avisa e não salva', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  await page.goto('/pacientes')
  await page.getByRole('button', { name: 'Novo paciente' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Novo paciente' })
  await dialog.getByLabel('Nome completo').fill('Paciente Com CPF')
  const cpf = dialog.getByLabel('CPF')
  await expect(cpf).toHaveAttribute('inputmode', 'numeric')

  // inválido: erro em linha, nada é enviado
  await cpf.pressSequentially('52998224724')
  await expect(cpf).toHaveValue('529.982.247-24')
  const posts = []
  page.on('request', (request) => request.method() === 'POST' && request.url().endsWith('/api/patients') && posts.push(request))
  await dialog.getByRole('button', { name: 'Cadastrar' }).click()
  await expect(dialog.getByText('CPF inválido.')).toBeVisible()
  await expect(cpf).toHaveAttribute('aria-invalid', 'true')
  await expect(cpf).toBeFocused()
  expect(posts).toEqual([])
  expect(await api.get('/patients')).toEqual([])

  // corrigido: o erro some enquanto digita e o cadastro vai com os dígitos
  await cpf.fill('')
  await cpf.pressSequentially(CPF)
  await expect(cpf).toHaveValue('529.982.247-25')
  await expect(dialog.getByText('CPF inválido.')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Cadastrar' }).click()
  await expect(page).toHaveURL(/\/pacientes\/\d+\/anamnese$/)
  await expect(page.locator('.patient-head .meta')).toContainText('CPF 529.982.247-25')
  const [saved] = await api.get('/patients')
  expect(saved.cpf).toBe(CPF)
  expect(errors).toEqual([])
})

test('paciente: cadastro com CPF já usado mostra a mensagem no campo', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  await api.post('/patients', { full_name: 'Primeiro Cadastro', cpf: CPF })
  await page.goto('/pacientes')
  await page.getByRole('button', { name: 'Novo paciente' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Novo paciente' })
  await dialog.getByLabel('Nome completo').fill('Segundo Cadastro')
  await dialog.getByLabel('CPF').fill('529.982.247-25')
  await dialog.getByRole('button', { name: 'Cadastrar' }).click()
  await expect(dialog.getByText('Já existe um paciente com este CPF.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cadastrar' })).toBeEnabled()
  expect((await api.get('/patients')).map((p) => p.full_name)).toEqual(['Primeiro Cadastro'])
  // o 422 é a resposta certa deste cenário; o navegador sempre o registra no console
  expect(errors.filter((line) => !line.includes('status of 422'))).toEqual([])
})

test('paciente: editar paciente antigo inclui o CPF, e a lista acha pelo CPF', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const antigo = await createPatient(api, 'Paciente Antigo')
  await createPatient(api, 'Outra Paciente')
  await api.post('/patients', { full_name: 'Terceira Paciente', cpf: OUTRO_CPF })
  await page.goto(`/pacientes/${antigo.id}/anamnese`)
  await expect(page.locator('.patient-head .meta')).not.toContainText('CPF')

  await page.getByRole('button', { name: 'Editar dados' }).click()
  const dialog = page.getByRole('dialog', { name: 'Editar dados' })
  await expect(dialog.getByLabel('Nome completo')).toHaveValue('Paciente Antigo')
  await expect(dialog.getByLabel('CPF')).toHaveValue('')
  await dialog.getByLabel('Telefone').fill('11 90000-0000')
  await dialog.getByLabel('CPF').fill(CPF)
  await expect(dialog.getByLabel('CPF')).toHaveValue('529.982.247-25')
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.patient-head .meta')).toContainText('CPF 529.982.247-25 · 11 90000-0000')
  expect((await api.get(`/patients/${antigo.id}`)).cpf).toBe(CPF)

  // busca pelo CPF, com e sem pontuação
  await page.goto('/pacientes')
  const search = page.getByLabel('Buscar paciente')
  const rows = page.locator('.patient-row')
  await expect(rows).toHaveCount(3)
  await search.fill('529.982.247-25')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Paciente Antigo')
  await search.fill('52998')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Paciente Antigo')
  expect(errors).toEqual([])
})

test('paciente: com dados ocultos não há "Editar dados", e mostrar devolve o CPF', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await api.post('/patients', { full_name: 'Paciente Oculto', cpf: CPF })
  await page.goto(`/pacientes/${patient.id}/anamnese`)
  await page.getByRole('button', { name: 'Ocultar dados' }).click()
  await page.getByRole('dialog', { name: 'Ocultar dados do paciente' }).getByRole('button', { name: 'Ocultar dados' }).click()
  await expect(page.getByRole('button', { name: 'Mostrar dados' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Editar dados' })).toHaveCount(0)
  await expect(page.locator('.patient-head .meta')).not.toContainText('CPF')

  // enquanto oculto, outro cadastro recebe o mesmo CPF: mostrar volta sem o CPF e avisa
  await api.post('/patients', { full_name: 'Cadastro Novo', cpf: CPF })
  await page.getByRole('button', { name: 'Mostrar dados' }).click()
  await expect(page.getByRole('heading', { name: 'Paciente Oculto' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveText('O CPF deste paciente já está em outro cadastro; confira antes de preencher.')
  await expect(page.locator('.patient-head .meta')).not.toContainText('CPF')
  await expect(page.getByRole('button', { name: 'Editar dados' })).toBeVisible()
  expect(errors).toEqual([])
})
