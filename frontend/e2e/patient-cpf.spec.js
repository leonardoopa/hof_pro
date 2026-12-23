import { expect, test } from '@playwright/test'
import { collectPageErrors, signIn } from './helpers.js'

// CPFs gerados só para teste (dígitos verificadores válidos, de ninguém).
const CPF = '52998224725'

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
