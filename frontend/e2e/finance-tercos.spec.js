import { expect, test } from '@playwright/test'
import { collectPageErrors, signIn } from './helpers.js'

const SUGGESTION = 'Trocar por "Botox — Terço superior completo": R$ 1.200,00 (no lugar de R$ 1.050,00)'

test('financeiro: preço de terço completo vira sugestão de troca no rascunho, com Trocar e Desfazer', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const patient = await api.post('/patients', { full_name: 'Paciente Terço' })
  await api.post('/finance/price-items', { name: 'Botox por unidade', treatment: 'botox', unit_price_cents: 2500 })
  const plan = await api.post(`/patients/${patient.id}/plans`, {
    points: [
      { region: 'testa', treatment: 'botox', x: 0.5, y: 0.2, amount: 10 },
      { region: 'glabela', treatment: 'botox', x: 0.5, y: 0.3, amount: 20 },
      { region: 'periorbital', treatment: 'botox', x: 0.3, y: 0.35, amount: 12 },
    ],
  })

  // cadastro do preço fechado pela tela
  await page.goto('/financeiro')
  await page.getByRole('tab', { name: 'Preços' }).click()
  await page.getByRole('button', { name: 'Novo preço' }).first().click()
  const form = page.getByRole('dialog', { name: 'Novo preço' })
  await form.getByLabel('Região (opcional)').selectOption({ label: 'Terço superior completo' })
  await expect(form.getByLabel('Nome')).toHaveValue('Botox — Terço superior completo')
  await form.getByLabel('Preço do terço completo (R$)').fill('1.200,00')
  await form.getByRole('button', { name: 'Salvar' }).click()
  const row = page.getByRole('row', { name: /Botox — Terço superior completo/ })
  await expect(row.getByRole('cell', { name: 'Terço superior completo', exact: true })).toBeVisible()
  await expect(row.getByRole('cell', { name: 'R$ 1.200,00', exact: true })).toBeVisible() // fechado: sem "por U"

  // orçamento do plano continua por unidade; a sugestão aparece no rascunho
  const budget = await api.post(`/finance/budgets/from-plan/${plan.id}`)
  expect(budget.total_cents).toBe(105000) // 42 U × R$ 25,00
  await page.getByRole('tab', { name: 'Orçamentos' }).click()
  await page.getByRole('button', { name: `Abrir orçamento nº ${budget.id}` }).click()
  const dialog = page.getByRole('dialog', { name: `Orçamento nº ${budget.id}` })
  const descriptions = dialog.getByLabel(/^Descrição do item/)
  const total = dialog.locator('.fin-sum .due dd')
  await expect(dialog.getByText(SUGGESTION)).toBeVisible()
  await expect(descriptions).toHaveCount(3)

  // quantidade editada à mão continua contando (a sugestão usa a origem da linha, não o texto)
  await dialog.getByLabel('Quantidade do item 1').fill('14')
  await expect(dialog.getByText('(no lugar de R$ 1.150,00)')).toBeVisible()
  await dialog.getByLabel('Quantidade do item 1').fill('10')
  await expect(dialog.getByText(SUGGESTION)).toBeVisible()

  await dialog.getByRole('button', { name: 'Trocar', exact: true }).click()
  await expect(descriptions).toHaveCount(1)
  await expect(dialog.getByLabel('Descrição do item 1')).toHaveValue('Botox — Terço superior completo')
  await expect(dialog.getByLabel('Quantidade do item 1')).toHaveValue('1')
  await expect(dialog.getByLabel('Unidade do item 1')).toHaveValue('terço')
  await expect(dialog.getByLabel('Preço unitário do item 1 em reais')).toHaveValue('1.200,00')
  await expect(total).toHaveText('R$ 1.200,00')
  await expect(dialog.getByText(SUGGESTION)).toHaveCount(0)

  await dialog.getByRole('button', { name: 'Desfazer' }).click()
  await expect(descriptions).toHaveCount(3)
  await expect(descriptions.nth(0)).toHaveValue('Botox — Testa')
  await expect(descriptions.nth(1)).toHaveValue('Botox — Glabela')
  await expect(descriptions.nth(2)).toHaveValue('Botox — Periorbital (pés de galinha)')
  await expect(total).toHaveText('R$ 1.050,00')
  await expect(dialog.getByRole('button', { name: 'Salvar alterações' })).toBeDisabled() // voltou ao que estava salvo

  // salva com a troca e reabre: a linha de terço continua e não há sugestão
  await dialog.getByRole('button', { name: 'Trocar', exact: true }).click()
  await dialog.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByText('Alterações salvas.')).toBeVisible()
  const saved = await api.get(`/finance/budgets/${budget.id}`)
  expect(saved.items.map((i) => [i.description, i.quantity, i.unit, i.total_cents, i.treatment, i.group])).toEqual([
    ['Botox — Terço superior completo', 1, 'terço', 120000, 'botox', 'superior'],
  ])
  expect(saved.total_cents).toBe(120000)
  await dialog.getByRole('button', { name: 'Fechar', exact: true }).click()
  await page.getByRole('button', { name: `Abrir orçamento nº ${budget.id}` }).click()
  await expect(dialog.getByLabel('Descrição do item 1')).toHaveValue('Botox — Terço superior completo')
  await expect(descriptions).toHaveCount(1)
  await expect(total).toHaveText('R$ 1.200,00')
  await expect(dialog.getByText(/^Trocar por/)).toHaveCount(0)
  expect(errors).toEqual([])
})
