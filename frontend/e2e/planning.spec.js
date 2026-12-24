import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { REGIONS } from '../src/planning/regions.js'
import { MODEL_TEMPLATE } from '../src/planning/modelFace.js'
import { PENDING_COLOR } from '../src/planning/pointFlow.js'
import { blockFaceDetection, collectPageErrors, createPatient, signIn, syntheticPhoto } from './helpers.js'

const planningUrl = (patient) => `/pacientes/${patient.id}/planejamento`
const shot = (name) => join(process.env.E2E_SHOTS_DIR ?? test.info().outputDir, name)
const measure = (...values) => process.env.E2E_MEASURE && console.log('[medida]', ...values)

// Só o erro de rede causado pelo próprio bloqueio da detecção é ignorado.
const appErrors = (errors) => errors.filter((line) => !line.includes('net::ERR_FAILED'))

async function prepare(page) {
  const errors = collectPageErrors(page)
  await blockFaceDetection(page)
  const api = await signIn(page)
  const patient = await createPatient(api)
  return { errors, api, patient }
}

const referenceFace = (page) => page.getByAltText('Rosto simétrico de referência')

/** Espera o rosto de referência carregar e o palco parar de mudar de tamanho: as posições em % dependem dele. */
async function faceReady(page) {
  const face = referenceFace(page)
  await expect(face).toBeVisible()
  await expect.poll(() => face.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true)
  await expect.poll(async () => {
    const a = await page.locator('.stage').boundingBox()
    await page.waitForTimeout(100)
    const b = await page.locator('.stage').boundingBox()
    return a && b && a.width === b.width && a.height === b.height && a.x === b.x && a.y === b.y
  }).toBe(true)
}

/** Paciente novo, sem plano: o planejamento abre direto no rosto de referência, vazio. */
async function openEmpty(page) {
  const context = await prepare(page)
  await page.goto(planningUrl(context.patient))
  await faceReady(page)
  return context
}

/**
 * Plano salvo pela API: a tela abre direto nele, sobre o rosto de referência. Com `photo`, o plano é dos antigos,
 * salvo com a foto do paciente (photo_id).
 */
async function openWithPlan(page, points, { apply = false, photo = false, before } = {}) {
  const context = await prepare(page)
  const { api, patient } = context
  if (before) await before(context)
  const photoMeta = photo ? await api.upload(`/patients/${patient.id}/photos`, await syntheticPhoto(page)) : null
  const plan = await api.post(`/patients/${patient.id}/plans`, { ...(photoMeta && { photo_id: photoMeta.id }), title: 'Plano E2E', notes: '', points })
  if (apply) await api.post(`/plans/${plan.id}/apply`)
  await page.goto(planningUrl(patient))
  await faceReady(page)
  return { ...context, plan }
}

/** Todas as posições do rosto de referência como pontos, sem quantidade: 20 regiões e 35 hotspots. */
const everyPosition = () =>
  MODEL_TEMPLATE.map(({ region, point_key, x, y }) => ({ region, point_key, x, y, treatment: 'preenchimento', amount: 0 }))

/** Plano com todas as posições, ainda sem quantidade: estes testes partem do modelo inteiro. */
const openWithEveryPosition = (page, options) => openWithPlan(page, everyPosition(), options)

/** Todas as regiões preenchidas, alternando unidades para os rótulos ficarem no tamanho real de uso. */
const everyRegionFilled = () =>
  MODEL_TEMPLATE.map(({ region, point_key, x, y }, i) => ({
    region,
    point_key,
    x,
    y,
    treatment: i % 2 ? 'botox' : 'preenchimento',
    amount: i % 2 ? 2 : 0.5,
  }))

/** Modelo inteiro salvo, com quantidade só nas regiões pedidas. */
const planWithAmountsIn = (...regions) =>
  MODEL_TEMPLATE.map(({ region, point_key, x, y }) => ({
    region,
    point_key,
    x,
    y,
    treatment: 'preenchimento',
    amount: regions.includes(region) ? 0.5 : 0,
  }))

// Hotspot de uma região na visão geral; o nome acessível traz o total dela ("Testa: 7 U. Abrir região").
const regionSpot = (page, label, total) => page.getByRole('button', { name: `${label}: ${total}. Abrir região` })
const regionJump = (page) => page.getByLabel('Ir para região')
// Totais do cabeçalho; o título diz qual é qual.
const summary = (page, label) => page.getByTitle(new RegExp(`^${label}`))
// Escolha do tratamento do ponto selecionado, no painel sobre a imagem (pendente: a pergunta é o título).
const pointPicker = (page) => page.getByRole('group', { name: /^(Qual tratamento neste ponto\?|Tratamento deste ponto)$/ })
const treatmentButton = (page, name) => pointPicker(page).getByRole('button', { name: new RegExp(`^${name}`) })
const nextPicker = (page) => page.getByRole('group', { name: 'Tratamento dos próximos pontos' })
const nextNotice = (page) => page.getByRole('button', { name: /^Próximos pontos:/ })
const PENDING_QUESTION = 'Qual tratamento neste ponto?'
const SAVE_BLOCKED = 'Escolha o tratamento do ponto marcado antes de salvar.'
const backToOverview = (page) => page.getByRole('button', { name: 'Todas as regiões' })
const saveButton = (page) => page.getByRole('button', { name: 'Salvar plano' })
const unsavedNote = (page) => page.getByText('Alterações não salvas')
const row = (page, index) => page.locator('.prow').nth(index)
const plus = (page, index) => row(page, index).getByRole('button', { name: 'Aumentar' })
const minus = (page, index) => row(page, index).getByRole('button', { name: 'Diminuir' })
const amountInput = (page, index) => row(page, index).locator('.amount input')

/** Espera o zoom terminar: medir durante a transição daria posições intermediárias. */
const settled = (page) =>
  page.evaluate(() => Promise.all(document.querySelector('.stage-inner').getAnimations().map((a) => a.finished.catch(() => {}))))

/**
 * Espera a página parar: nenhuma animação rodando e a rolagem (a suave do reveal não aparece em getAnimations) igual
 * por dois quadros. Medir ou tocar antes disso pega o palco ou o painel no meio do caminho.
 */
async function pageSettled(page) {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()))
          const y = window.scrollY
          await frame()
          await frame()
          return window.scrollY === y && document.getAnimations().every((a) => a.playState !== 'running')
        }),
      { timeout: 15_000 },
    )
    .toBe(true)
}

/** Toque no palco numa fração dele (0..1), medido com a página parada. */
async function tapStage(page, fx, fy) {
  await pageSettled(page)
  const stage = await page.locator('.stage').boundingBox()
  const position = { x: stage.width * fx, y: stage.height * fy }
  await page.locator('.stage').click({ position })
  return { x: stage.x + position.x, y: stage.y + position.y }
}

/** "Ir para região" fica na barra; em tela estreita, dentro de "Mais opções do plano". */
async function jumpTo(page, label) {
  const more = page.getByRole('button', { name: 'Mais opções do plano' })
  if (await more.isVisible()) await more.click()
  await regionJump(page).selectOption({ label })
}

async function openRegion(page, label) {
  await jumpTo(page, label)
  await expect(page.locator('.stage-toolbar strong')).toHaveText(label)
  await settled(page)
  await pageSettled(page)
}

const fractionOf = (locator) => locator.evaluate((el) => ({ x: parseFloat(el.style.left) / 100, y: parseFloat(el.style.top) / 100 }))

const rectsOf = (page, selector) =>
  page.locator(selector).evaluateAll((elements) =>
    elements.map((el) => {
      const { left, right, top, bottom, width, height } = el.getBoundingClientRect()
      return { name: el.getAttribute('aria-label') ?? el.textContent, left, right, top, bottom, x: left + width / 2, y: top + height / 2 }
    }),
  )

const stageRect = (page) =>
  page.locator('.stage').evaluate((el) => {
    const { left, right, top, bottom } = el.getBoundingClientRect()
    return { left, right, top, bottom }
  })

const outside = (rects, stage) =>
  rects
    .filter((r) => r.left < stage.left - 0.5 || r.right > stage.right + 0.5 || r.top < stage.top - 0.5 || r.bottom > stage.bottom + 0.5)
    .map((r) => r.name)

/** Largura da rolagem da página e os elementos que passam da tela (o conteúdo do palco é recortado por ele, não conta). */
const horizontalOverflow = (page) =>
  page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
    offenders: [...document.querySelectorAll('body *')]
      .filter((el) => !el.closest('.stage-inner') && el.getBoundingClientRect().right > window.innerWidth + 0.5)
      .slice(0, 8)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className} (até ${Math.round(el.getBoundingClientRect().right)} px)`)
      .join(', '),
  }))

/** Arrasta com o mouse e devolve onde o cursor foi solto. */
async function dragBy(page, target, dx, dy) {
  const box = await target.boundingBox()
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + dx, start.y + dy, { steps: 8 })
  await page.mouse.up()
  return { x: start.x + dx, y: start.y + dy }
}

test.describe('rosto de referência', () => {
  test('abre direto no rosto de referência, sem botões de foto nem de sugestão', async ({ page }) => {
    const { errors } = await openEmpty(page)
    await expect(referenceFace(page)).toBeVisible()
    for (const name of ['Tirar foto', 'Enviar foto', 'Rosto simétrico', 'Sugerir pontos', 'Simular resultado', 'Nova foto', 'Trocar foto', 'Usar foto do paciente']) {
      await expect.soft(page.getByRole('button', { name, exact: true }), `botão "${name}"`).toHaveCount(0)
    }
    await expect(page.locator('.symmetry')).toHaveCount(0)
    await expect(page.locator('.planning input[type=file]')).toHaveCount(0)
    await expect(page.locator('.hotspot'), 'plano vazio, sem pontos prontos').toHaveCount(0)
    await expect(page.locator('.hud-hint.hud-top')).toHaveText('Toque numa região do rosto para ampliar.')
    await expect(regionJump(page).locator('option:not([value=""])')).toHaveCount(20)
    await expect(regionJump(page).locator('optgroup')).toHaveCount(4)
    await expect(unsavedNote(page)).toHaveCount(0)
    expect(appErrors(errors)).toEqual([])
  })

  test('plano antigo com foto abre no rosto de referência', async ({ page }) => {
    const { errors } = await openWithPlan(
      page,
      [
        { region: 'testa', treatment: 'botox', x: 0.44, y: 0.36, amount: 4 },
        { region: 'testa', treatment: 'botox', x: 0.56, y: 0.36, amount: 3 },
      ],
      { photo: true },
    )
    await expect(referenceFace(page)).toBeVisible()
    await expect(page.getByAltText('Foto frontal do paciente')).toHaveCount(0)
    await expect(page.locator('.hotspot')).toHaveCount(1)
    await expect(regionSpot(page, 'Testa', '7 U')).toBeVisible()
    await expect(unsavedNote(page)).toHaveCount(0)
    expect(appErrors(errors)).toEqual([])
  })

  test('ao salvar, o plano vai sem foto', async ({ page }) => {
    const { errors, api, patient } = await openEmpty(page)
    await openRegion(page, 'Testa')
    await tapStage(page, 0.5, 0.5)
    await treatmentButton(page, 'Botox').click()
    await expect(page.locator('.prow')).toHaveCount(1)
    await saveButton(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Plano salvo' })).toBeVisible()

    const [summaryRow] = await api.get(`/patients/${patient.id}/plans`)
    const plan = await api.get(`/plans/${summaryRow.id}`)
    expect(plan.photo_id).toBeNull()
    expect(plan.points).toHaveLength(1)
    expect(appErrors(errors)).toEqual([])
  })
})

test.describe('zoom de região', () => {
  test('cada região abre pela lista com pontos nomeados, alerta de risco e lados corretos', async ({ page }) => {
    test.setTimeout(150_000)
    const { errors } = await openWithEveryPosition(page)

    for (const region of REGIONS) {
      await test.step(region.label, async () => {
        await openRegion(page, region.label)
        const names = Object.values(region.points).sort()
        const checkPoints = async () => {
          const shown = await page.locator('.pname').allTextContents()
          expect.soft(shown.sort(), `nomes de ${region.label}`).toEqual(names)
          expect.soft(await page.locator('.pt').count(), `pontos na foto de ${region.label}`).toBe(names.length)
          await settled(page)
          const away = outside(await rectsOf(page, '.pt'), await stageRect(page))
          expect.soft(away, `pontos fora do palco em ${region.label}`).toEqual([])
        }

        const sides = page.getByRole('group', { name: 'Lado do rosto' })
        if (region.bilateral) {
          for (const side of ['Lado direito', 'Lado esquerdo']) {
            await sides.getByRole('button', { name: side }).click()
            await expect(sides.getByRole('button', { name: side })).toHaveAttribute('aria-pressed', 'true')
            await expect(page.locator('.card-title').filter({ hasText: side })).toBeVisible()
            await checkPoints()
          }
        } else {
          await expect.soft(sides).toHaveCount(0)
          await checkPoints()
        }

        if (region.risk) await expect.soft(page.locator('.risk-note')).toHaveText(region.risk)
        else await expect.soft(page.locator('.risk-note')).toHaveCount(0)

        await backToOverview(page).click()
        await expect(page.locator('.hotspot')).toHaveCount(35)
      })
    }
    expect(appErrors(errors)).toEqual([])
  })

  test('hotspot abre a região no lado clicado; a boca tem os 8 pontos', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)

    await page.getByRole('button', { name: /^Malar \(lado esquerdo\):/ }).click()
    await expect(page.locator('.stage-toolbar strong')).toHaveText('Malar')
    await expect(page.getByRole('group', { name: 'Lado do rosto' }).getByRole('button', { name: 'Lado esquerdo' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.risk-note')).toBeVisible()
    await backToOverview(page).click()

    await page.getByRole('button', { name: /^Zigomático \(lado direito\):/ }).click()
    await expect(page.locator('.stage-toolbar strong')).toHaveText('Zigomático')
    await expect(page.locator('.risk-note')).toHaveCount(0)
    await backToOverview(page).click()

    await page.getByRole('button', { name: /^Boca \(lábios\):/ }).click()
    await expect(page.locator('.stage-toolbar strong')).toHaveText('Boca (lábios)')
    await expect(page.getByRole('group', { name: 'Lado do rosto' })).toHaveCount(0)
    await expect(page.locator('.risk-note')).toBeVisible()
    await expect(page.locator('.pt')).toHaveCount(8)
    const names = await page.locator('.pname').allTextContents()
    expect(names.sort()).toEqual(Object.values(REGIONS.find((r) => r.key === 'boca').points).sort())
    await backToOverview(page).click()
    await expect(page.locator('.hotspot')).toHaveCount(35)
    expect(appErrors(errors)).toEqual([])
  })

  test('todos os 35 hotspots recebem o clique, sem um cobrir o outro', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    const hotspots = page.locator('.hotspot')
    for (let i = 0; i < 35; i++) await hotspots.nth(i).click({ trial: true, timeout: 3000 })
    expect(appErrors(errors)).toEqual([])
  })
})

test.describe('quantidade', () => {
  test('+ num ponto zerado usa a dose inicial do tratamento dele; o resumo acompanha; toxina em U e o resto em ml', async ({ page }) => {
    const keys = ['preenchimento', 'botox', 'bioestimulador', 'skinbooster', 'outro']
    const testa = MODEL_TEMPLATE.filter((p) => p.region === 'testa')
    const nariz = MODEL_TEMPLATE.find((p) => p.region === 'nariz')
    const { errors } = await openWithPlan(page, [
      ...testa.map(({ region, point_key, x, y }, i) => ({ region, point_key, x, y, treatment: keys[i], amount: 0 })),
      { region: 'nariz', point_key: nariz.point_key, x: nariz.x, y: nariz.y, treatment: 'preenchimento', amount: 0 },
    ])
    await openRegion(page, 'Testa')

    const steps = [
      { key: 'preenchimento', value: '0,2', unit: 'ml', ml: '0,2 ml', units: '0 U' },
      { key: 'botox', value: '2', unit: 'U', ml: '0,2 ml', units: '2 U' },
      { key: 'bioestimulador', value: '0,5', unit: 'ml', ml: '0,7 ml', units: '2 U' },
      { key: 'skinbooster', value: '0,1', unit: 'ml', ml: '0,8 ml', units: '2 U' },
      { key: 'outro', value: '0,1', unit: 'ml', ml: '0,9 ml', units: '2 U' },
    ]
    for (const [index, step] of steps.entries()) {
      await plus(page, index).click()
      await expect(amountInput(page, index)).toHaveValue(step.value)
      await expect(row(page, index).locator('.unit')).toHaveText(step.unit)
      await expect(row(page, index).getByRole('combobox', { name: `Tratamento do ponto ${index + 1}` })).toHaveValue(step.key)
      await expect(summary(page, 'Total de ml')).toHaveText(step.ml)
      await expect(summary(page, 'Total de unidades')).toHaveText(step.units)
      await expect(summary(page, 'Número de áreas')).toHaveText('1 área')
    }

    await plus(page, 0).click()
    await expect(amountInput(page, 0)).toHaveValue('0,3')
    await expect(summary(page, 'Total de ml')).toHaveText('1 ml')
    await plus(page, 1).click()
    await expect(amountInput(page, 1)).toHaveValue('3')
    await expect(summary(page, 'Total de unidades')).toHaveText('3 U')
    await minus(page, 1).click()
    await expect(amountInput(page, 1)).toHaveValue('2')

    await backToOverview(page).click()
    await expect(regionSpot(page, 'Testa', '2 U e 1 ml')).toBeVisible()
    await openRegion(page, 'Nariz')
    await plus(page, 0).click()
    await expect(summary(page, 'Número de áreas')).toHaveText('2 áreas')
    await expect(summary(page, 'Total de ml')).toHaveText('1,2 ml')
    expect(appErrors(errors)).toEqual([])
  })

  for (const [typed, total, value] of [
    ['0,3', '0,3 ml', '0,3'],
    ['1,5', '1,5 ml', '1,5'],
    ['0.3', '0,3 ml', '0,3'],
    ['1.5', '1,5 ml', '1,5'],
  ]) {
    test(`quantidade digitada tecla a tecla como ${typed} vale ${total}`, async ({ page }) => {
      const { errors } = await openWithEveryPosition(page)
      await openRegion(page, 'Testa')
      await amountInput(page, 0).selectText()
      await page.keyboard.type(typed)
      await expect(summary(page, 'Total de ml')).toHaveText(total)
      await amountInput(page, 0).blur()
      await expect(amountInput(page, 0)).toHaveValue(value)
      expect(appErrors(errors)).toEqual([])
    })
  }

  test('casas decimais além de duas são arredondadas no campo, não só no total', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    await amountInput(page, 0).selectText()
    await page.keyboard.type('0,123')
    await expect(amountInput(page, 0)).toHaveValue('0,12')
    await expect(summary(page, 'Total de ml')).toHaveText('0,12 ml')
    expect(appErrors(errors)).toEqual([])
  })

  test('setas do teclado no campo sobem e descem a quantidade', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    await amountInput(page, 0).focus()
    await page.keyboard.press('ArrowUp')
    await expect(amountInput(page, 0)).toHaveValue('0,2')
    await page.keyboard.press('ArrowUp')
    await expect(amountInput(page, 0)).toHaveValue('0,3')
    await page.keyboard.press('ArrowDown')
    await expect(amountInput(page, 0)).toHaveValue('0,2')
    expect(appErrors(errors)).toEqual([])
  })

  test('quantidade fora dos limites é contida entre 0 e 200', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    await amountInput(page, 0).fill('999')
    await expect(amountInput(page, 0)).toHaveValue('200')
    await amountInput(page, 0).fill('-5')
    await expect(amountInput(page, 0)).toHaveValue('0')
    await expect(summary(page, 'Total de ml')).toHaveText('0 ml')
    expect(appErrors(errors)).toEqual([])
  })

  test('tratamento trocado na linha para outra unidade usa a dose inicial, e + continua nele', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    await row(page, 0).getByRole('combobox', { name: 'Tratamento do ponto 1' }).selectOption('botox')
    await expect(amountInput(page, 0)).toHaveValue('2')
    await plus(page, 0).click()
    await expect(row(page, 0).getByRole('combobox', { name: 'Tratamento do ponto 1' })).toHaveValue('botox')
    await expect(amountInput(page, 0)).toHaveValue('3')
    await expect(summary(page, 'Total de unidades')).toHaveText('3 U')
    expect(appErrors(errors)).toEqual([])
  })

  test('a linha do ponto mostra a quantidade, e nada na tela fala em preço', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    await expect(row(page, 0).locator('.amount')).toContainText('Quantidade')
    await expect(page.locator('.planning')).not.toContainText(/R\$|pre[cç]o/i)
    expect(appErrors(errors)).toEqual([])
  })

  test('zerar todas as quantidades tira a área do resumo', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    await plus(page, 0).click()
    await row(page, 1).getByRole('combobox', { name: 'Tratamento do ponto 2' }).selectOption('botox')
    await expect(amountInput(page, 1)).toHaveValue('2')
    await expect(summary(page, 'Número de áreas')).toHaveText('1 área')

    await minus(page, 0).click()
    await minus(page, 0).click()
    await expect(amountInput(page, 0)).toHaveValue('0')
    await expect(minus(page, 0)).toBeDisabled()
    await expect(summary(page, 'Número de áreas'), 'ainda há um ponto com quantidade').toHaveText('1 área')

    await amountInput(page, 1).fill('0')
    await expect(summary(page, 'Número de áreas')).toHaveText('0 áreas')
    expect(appErrors(errors)).toEqual([])
  })
})

/** Centro de uma região no rosto de referência: a média das posições sugeridas dela. */
function centerOf(region, side = 'C') {
  const pts = MODEL_TEMPLATE.filter((p) => p.region === region && p.side === side)
  return { x: pts.reduce((sum, p) => sum + p.x, 0) / pts.length, y: pts.reduce((sum, p) => sum + p.y, 0) / pts.length }
}

test.describe('o rosto é o alvo', () => {
  test('com o plano vazio, o cursor mostra a região e o toque abre e amplia a mais próxima', async ({ page }) => {
    const { errors } = await openEmpty(page)
    await expect(page.locator('.hotspot')).toHaveCount(0)
    const stage = await page.locator('.stage').boundingBox()
    const at = ({ x, y }) => ({ x: stage.width * x, y: stage.height * y })

    const malar = at(centerOf('malar', 'E'))
    await page.mouse.move(stage.x + malar.x, stage.y + malar.y)
    await expect(page.locator('.region-aim b')).toHaveText('Malar E')

    await page.locator('.stage').click({ position: at(centerOf('nariz')) })
    await expect(page.locator('.stage-toolbar strong')).toHaveText('Nariz')
    await settled(page)
    const scale = await page.locator('.stage-inner').evaluate((el) => Number(el.style.getPropertyValue('--s')))
    expect(scale, 'a região vazia também amplia').toBeGreaterThan(1.5)
    await expect(page.getByText('Nenhum ponto nesta região')).toBeVisible()
    expect(appErrors(errors)).toEqual([])
  })
})

// Fossa piriforme fica entre a asa do nariz, o LLSAN e o sulco nasolabial: o toque precisa cair na região certa.
for (const { width, height } of [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
]) {
  test.describe(`fossa piriforme em ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })

    test('tocar na base da asa do nariz abre a fossa piriforme do lado certo, sem roubar Nariz nem Nasolabial', async ({ page }) => {
      const { errors } = await openEmpty(page)
      const sides = page.getByRole('group', { name: 'Lado do rosto' })
      const opens = async (where, label, side) => {
        await pageSettled(page)
        const stage = await page.locator('.stage').boundingBox()
        await page.locator('.stage').click({ position: { x: stage.width * where.x, y: stage.height * where.y } })
        await expect(page.locator('.stage-toolbar strong')).toHaveText(label)
        if (side) await expect(sides.getByRole('button', { name: side })).toHaveAttribute('aria-pressed', 'true')
        await settled(page)
        await backToOverview(page).click()
        await settled(page)
      }
      const toward = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
      const fossaD = centerOf('fossa_piriforme', 'D')
      const fossaE = centerOf('fossa_piriforme', 'E')
      const sulcoD = centerOf('nasolabial', 'D')
      const sulcoE = centerOf('nasolabial', 'E')

      await opens(fossaD, 'Fossa piriforme', 'Lado direito')
      await opens(fossaE, 'Fossa piriforme', 'Lado esquerdo')
      await opens(centerOf('nariz'), 'Nariz')
      await opens(MODEL_TEMPLATE.find((p) => p.region === 'nariz' && p.point_key === 'ponta'), 'Nariz')
      await opens(sulcoD, 'Nasolabial', 'Lado direito')
      await opens(sulcoE, 'Nasolabial', 'Lado esquerdo')
      // no sulco, um pouco acima do ponto sugerido (na direção da asa), ainda é Nasolabial
      await opens(toward(sulcoD, fossaD, 0.35), 'Nasolabial', 'Lado direito')
      await opens(centerOf('gengival', 'D'), 'Sorriso gengival (LLSAN)', 'Lado direito')

      await jumpTo(page, 'Fossa piriforme')
      await expect(page.locator('.risk-note')).toHaveText('Preenchedor: risco vascular alto (artéria angular).')
      expect(appErrors(errors)).toEqual([])
    })
  })
}

/** Pedidos que gravariam o plano (POST/PUT em /plans). */
function planWrites(page) {
  const writes = []
  page.on('request', (request) => {
    if (['POST', 'PUT'].includes(request.method()) && /\/plans(\/\d+)?$/.test(new URL(request.url()).pathname)) writes.push(request.url())
  })
  return writes
}

// Cor do ponto pendente, em rgb como o navegador devolve.
const NEUTRAL = `rgb(${PENDING_COLOR.match(/\w\w/g).map((h) => parseInt(h, 16)).join(', ')})`

test.describe('ponto nasce do toque', () => {
  test('primeiro toque cria ponto pendente e pergunta o tratamento', async ({ page }) => {
    const { errors } = await openEmpty(page)
    const writes = planWrites(page)
    const stage = await page.locator('.stage').boundingBox()
    await page.locator('.stage').click({ position: { x: stage.width * centerOf('nariz').x, y: stage.height * centerOf('nariz').y } })
    await expect(page.locator('.stage-toolbar strong')).toHaveText('Nariz')
    await settled(page)
    await expect(page.locator('.hud-bottom .hud-hint')).toHaveText('Toque no rosto para marcar um ponto.')
    await expect(page.locator('.pt')).toHaveCount(0)

    await pageSettled(page)
    const inner = await page.locator('.stage-inner').boundingBox()
    const tap = await tapStage(page, 0.4, 0.45)
    await expect(page.locator('.pt')).toHaveCount(1)
    const added = await fractionOf(page.locator('.pt'))
    expect(added.x).toBeCloseTo((tap.x - inner.x) / inner.width, 2)
    expect(added.y).toBeCloseTo((tap.y - inner.y) / inner.height, 2)

    // Pendente: cor neutra e borda tracejada no rosto, na lista e no painel; sem quantidade nem total.
    const point = page.locator('.pt.pending')
    await expect(point).toHaveCount(1)
    await expect(point).toHaveCSS('background-color', NEUTRAL)
    await expect(point).toHaveCSS('border-top-style', 'dashed')
    await expect(page.getByText(PENDING_QUESTION, { exact: true })).toBeVisible()
    await expect(pointPicker(page).getByRole('button', { pressed: true })).toHaveCount(0)
    await expect(row(page, 0).getByRole('combobox', { name: 'Tratamento do ponto 1' }).locator('option:checked')).toHaveText('Escolher tratamento')
    await expect(row(page, 0).locator('.pname')).toHaveCount(0)
    await expect(row(page, 0).locator('.badge')).toHaveCSS('background-color', NEUTRAL)
    await expect(plus(page, 0)).toBeDisabled()
    await expect(summary(page, 'Total de unidades')).toHaveText('0 U')
    await expect(summary(page, 'Total de ml')).toHaveText('0 ml')
    await expect(summary(page, 'Número de áreas')).toHaveText('0 áreas')
    await expect(unsavedNote(page)).toBeVisible()

    await saveButton(page).click()
    await expect(page.getByText(SAVE_BLOCKED)).toBeVisible()
    await page.waitForTimeout(300)
    expect(writes, 'nada é gravado com ponto pendente').toEqual([])
    await expect(unsavedNote(page)).toBeVisible()
    expect(appErrors(errors)).toEqual([])
  })

  test('depois da escolha, novos toques repetem tratamento e dose', async ({ page }) => {
    const { errors } = await openEmpty(page)
    await openRegion(page, 'Nariz')
    await tapStage(page, 0.3, 0.45)
    await treatmentButton(page, 'Botox').click()
    await expect(page.getByText(PENDING_QUESTION)).toHaveCount(0)
    await expect(treatmentButton(page, 'Botox')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.pt.pending')).toHaveCount(0)
    await expect(page.locator('.pt-amount')).toHaveText(['2'])
    await expect(page.locator('.hud-point-amount')).toHaveText('2 U')
    await expect(nextNotice(page)).toHaveText('Próximos pontos: Botox 2 U')

    await settled(page)
    await tapStage(page, 0.5, 0.6)
    await settled(page)
    await tapStage(page, 0.7, 0.45)
    await expect(page.locator('.pt')).toHaveCount(3)
    await expect(page.locator('.pt.pending')).toHaveCount(0)
    for (const index of [0, 1, 2]) {
      await expect(amountInput(page, index)).toHaveValue('2')
      await expect(row(page, index).locator('.unit')).toHaveText('U')
    }
    await expect(page.locator('.hud-point-amount'), 'o ponto novo fica escolhido').toHaveText('2 U')
    await expect(summary(page, 'Total de unidades')).toHaveText('6 U')
    await expect(page.getByText('Próximos pontos: Botox 2 U')).toBeVisible()
    expect(appErrors(errors)).toEqual([])
  })

  test('trocar os próximos pontos', async ({ page }) => {
    const { errors } = await openEmpty(page)
    await openRegion(page, 'Nariz')
    await tapStage(page, 0.3, 0.45)
    await treatmentButton(page, 'Botox').click()
    await settled(page)
    await tapStage(page, 0.7, 0.45)
    await expect(page.locator('.pt')).toHaveCount(2)

    await nextNotice(page).click()
    await expect(nextPicker(page).getByRole('button', { name: /^Botox/ })).toHaveAttribute('aria-pressed', 'true')
    await nextPicker(page).getByRole('button', { name: /^Preenchimento/ }).click()
    await expect(nextPicker(page)).toHaveCount(0)
    await expect(nextNotice(page)).toHaveText('Próximos pontos: Preenchimento 0,2 ml')

    await settled(page)
    await tapStage(page, 0.5, 0.6)
    await expect(page.locator('.pt')).toHaveCount(3)
    await expect(amountInput(page, 2)).toHaveValue('0,2')
    await expect(row(page, 2).locator('.unit')).toHaveText('ml')
    for (const index of [0, 1]) {
      await expect(row(page, index).getByRole('combobox', { name: `Tratamento do ponto ${index + 1}` })).toHaveValue('botox')
      await expect(amountInput(page, index)).toHaveValue('2')
    }
    await expect(summary(page, 'Total de unidades')).toHaveText('4 U')
    await expect(summary(page, 'Total de ml')).toHaveText('0,2 ml')
    expect(appErrors(errors)).toEqual([])
  })

  test('trocar o tratamento de um ponto entre unidades usa a dose inicial', async ({ page }) => {
    const { errors } = await openWithPlan(page, [{ region: 'testa', treatment: 'botox', x: 0.5, y: 0.25, amount: 6 }])
    await openRegion(page, 'Testa')
    await expect(page.locator('.hud-point-amount')).toHaveText('6 U')
    await expect(treatmentButton(page, 'Botox')).toHaveAttribute('aria-pressed', 'true')

    await treatmentButton(page, 'Preenchimento').click()
    await expect(page.locator('.hud-point-amount')).toHaveText('0,2 ml')
    await expect(amountInput(page, 0)).toHaveValue('0,2')
    await expect(summary(page, 'Total de unidades')).toHaveText('0 U')
    await expect(summary(page, 'Total de ml')).toHaveText('0,2 ml')

    // Mesma unidade: a quantidade fica.
    await plus(page, 0).click()
    await treatmentButton(page, 'Skinbooster').click()
    await expect(page.locator('.hud-point-amount')).toHaveText('0,3 ml')
    await treatmentButton(page, 'Botox').click()
    await expect(page.locator('.hud-point-amount')).toHaveText('2 U')
    expect(appErrors(errors)).toEqual([])
  })

  test('ponto pendente continua pendente ao trocar de região', async ({ page }) => {
    const { errors } = await openEmpty(page)
    const writes = planWrites(page)
    await openRegion(page, 'Nariz')
    await tapStage(page, 0.4, 0.45)
    await expect(page.locator('.pt.pending')).toHaveCount(1)

    await backToOverview(page).click()
    await expect(page.locator('.hotspot.pending')).toHaveCount(1)
    await expect(page.locator('.hotspot.pending')).toHaveCSS('--pending', PENDING_COLOR)
    await expect(page.locator('.dot'), 'pendente não tem quantidade para desenhar').toHaveCount(0)
    await openRegion(page, 'Testa')
    await expect(page.locator('.pt')).toHaveCount(0)

    await saveButton(page).click()
    await expect(page.getByText(SAVE_BLOCKED)).toBeVisible()
    await page.waitForTimeout(300)
    expect(writes).toEqual([])
    // O aviso leva até o ponto pendente.
    await expect(page.locator('.stage-toolbar strong')).toHaveText('Nariz')
    await expect(page.locator('.pt.pending.selected')).toHaveCount(1)
    await expect(page.getByText(PENDING_QUESTION, { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Remover o ponto selecionado' }).click()
    await expect(page.locator('.pt')).toHaveCount(0)
    await expect(page.getByText(SAVE_BLOCKED)).toHaveCount(0)
    await saveButton(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Plano salvo' })).toBeVisible()
    expect(writes).toHaveLength(1)
    expect(appErrors(errors)).toEqual([])
  })

  test('plano aplicado não cria ponto ao tocar', async ({ page }) => {
    const { errors } = await openWithPlan(page, everyRegionFilled(), { apply: true })
    await openRegion(page, 'Nariz')
    const before = await page.locator('.pt').count()
    expect(before).toBeGreaterThan(0)
    await tapStage(page, 0.15, 0.2)
    await tapStage(page, 0.85, 0.7)
    await expect(page.locator('.pt')).toHaveCount(before)
    await expect(page.locator('.prow')).toHaveCount(before)
    await expect(unsavedNote(page)).toHaveCount(0)
    expect(appErrors(errors)).toEqual([])
  })

  test('o painel do ponto fica abaixo do rosto: a parte de baixo da região aceita toque (1280x900)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    const { errors } = await openEmpty(page)
    const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    for (const label of ['Mento', 'Platisma (pescoço)']) {
      await test.step(label, async () => {
        await openRegion(page, label)
        const before = await page.locator('.pt').count()
        await tapStage(page, 0.5, 0.5)
        await expect(page.locator('.pt')).toHaveCount(before + 1)
        await expect(page.locator('.hud-point')).toBeVisible()
        await pageSettled(page)
        const stage = await page.locator('.stage').boundingBox()
        const hud = await page.locator('.hud-bottom').boundingBox()
        expect(overlap(stage, hud), `painel sobre o rosto em ${label}`).toBe(false)

        // Medido antes do toque: depois dele a página rola para mostrar o painel inteiro.
        const inner = await page.locator('.stage-inner').boundingBox()
        const tap = await tapStage(page, 0.5, 0.9)
        await expect(page.locator('.pt')).toHaveCount(before + 2)
        await pageSettled(page)
        const stageAfter = await page.locator('.stage').boundingBox()
        const added = await page.locator('.pt.selected').boundingBox()
        const center = { x: added.x + added.width / 2, y: added.y + added.height / 2 }
        const at = await fractionOf(page.locator('.pt.selected'))
        expect(at.y, 'ponto novo onde foi o toque').toBeCloseTo((tap.y - inner.y) / inner.height, 1)
        expect(center.y - stageAfter.y, 'ponto novo na faixa de baixo do rosto').toBeGreaterThan(stageAfter.height * 0.75)
        const overflow = await horizontalOverflow(page)
        expect.soft(overflow.scroll, overflow.offenders).toBeLessThanOrEqual(overflow.viewport)
        await expect.soft(page.locator('.zone-panel'), 'lista da região continua ao lado').toBeVisible()
        const panel = await page.locator('.zone-panel').boundingBox()
        expect.soft(panel.x, 'lista à direita do rosto').toBeGreaterThan(stage.x + stage.width)
        await backToOverview(page).click()
      })
    }
    expect(appErrors(errors)).toEqual([])
  })

  test('o enquadramento não muda ao tocar: o ponto fica onde foi tocado e os anteriores não saem do lugar', async ({ page }) => {
    const { errors } = await openEmpty(page)
    await openRegion(page, 'Mento')
    const frame = () => page.locator('.stage-inner').evaluate((el) => el.style.transform)
    // Posição na tela relativa ao palco: a página pode rolar para mostrar o painel, o palco vai junto.
    const onStage = async (locator) => {
      await pageSettled(page)
      const stage = await page.locator('.stage').boundingBox()
      const box = await locator.boundingBox()
      return { x: box.x + box.width / 2 - stage.x, y: box.y + box.height / 2 - stage.y }
    }
    const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
    const before = await frame()

    // Perto da borda de baixo à esquerda: antes, o ponto novo entrava no enquadramento e o zoom mudava.
    await pageSettled(page)
    const stage = await page.locator('.stage').boundingBox() // medido logo antes do toque
    await tapStage(page, 0.08, 0.92)
    await expect(page.locator('.pt')).toHaveCount(1)
    await pageSettled(page)
    expect(await frame(), 'zoom igual depois do toque').toBe(before)
    const first = await onStage(page.locator('.pt').first())
    expect(gap(first, { x: stage.width * 0.08, y: stage.height * 0.92 }), 'ponto sob o toque (px)').toBeLessThan(3)

    await treatmentButton(page, 'Botox').click()
    await tapStage(page, 0.92, 0.08)
    await expect(page.locator('.pt')).toHaveCount(2)
    await pageSettled(page)
    expect(await frame(), 'zoom igual depois do segundo toque').toBe(before)
    expect(gap(await onStage(page.locator('.pt').first()), first), 'primeiro ponto no mesmo lugar (px)').toBeLessThan(3)

    // Tocar de novo no mesmo lugar acerta o ponto que já está lá: escolhe, não duplica.
    await tapStage(page, 0.08, 0.92)
    await expect(page.locator('.pt')).toHaveCount(2)
    await expect(page.locator('.pt').first()).toHaveClass(/selected/)
    expect(appErrors(errors)).toEqual([])
  })

  test('salvar e recarregar', async ({ page }) => {
    const { errors, api, patient } = await openEmpty(page)
    await openRegion(page, 'Nariz')
    await tapStage(page, 0.3, 0.45)
    await treatmentButton(page, 'Botox').click()
    await settled(page)
    await tapStage(page, 0.7, 0.45)
    await expect(page.locator('.pt')).toHaveCount(2)
    await saveButton(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Plano salvo' })).toBeVisible()

    await page.reload()
    await faceReady(page)
    await expect(regionSpot(page, 'Nariz', '4 U')).toBeVisible()
    await openRegion(page, 'Nariz')
    await expect(page.locator('.pt')).toHaveCount(2)
    for (const index of [0, 1]) {
      await expect(amountInput(page, index)).toHaveValue('2')
      await expect(row(page, index).locator('.unit')).toHaveText('U')
    }
    await expect(page.locator('.pname')).toHaveCount(0)
    // Cada carregamento da tela começa sem tratamento para os próximos: o toque cria um ponto pendente.
    await expect(nextNotice(page)).toHaveCount(0)
    await tapStage(page, 0.5, 0.6)
    await expect(page.locator('.pt.pending')).toHaveCount(1)

    const [summaryRow] = await api.get(`/patients/${patient.id}/plans`)
    const plan = await api.get(`/plans/${summaryRow.id}`)
    expect(plan.points).toHaveLength(2)
    for (const p of plan.points) expect(p).toMatchObject({ region: 'nariz', point_key: '', treatment: 'botox', amount: 2 })
    expect(appErrors(errors)).toEqual([])
  })
})

test.describe('ocultar pontos', () => {
  test('sem hotspots nem marcas, só o rosto; "Mostrar pontos" restaura', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    await plus(page, 0).click()
    await backToOverview(page).click()
    await expect(page.locator('.hotspot')).toHaveCount(35)
    await expect(page.locator('.dot')).toHaveCount(1)

    await page.getByRole('button', { name: 'Ocultar pontos' }).click()
    await expect(page.locator('.hotspot')).toHaveCount(0)
    await expect(page.locator('.dot')).toHaveCount(0)
    await expect(referenceFace(page)).toBeVisible()

    await page.getByRole('button', { name: 'Mostrar pontos' }).click()
    await expect(page.locator('.hotspot')).toHaveCount(35)
    await expect(page.locator('.dot')).toHaveCount(1)
    expect(appErrors(errors)).toEqual([])
  })

})

test('hotspot vazio é um anel leve e o preenchido um círculo cheio, com a mesma área de toque', async ({ page }) => {
  const { errors } = await openWithPlan(page, planWithAmountsIn('boca'))
  const look = (locator) =>
    locator.evaluate((el) => {
      const ring = getComputedStyle(el, '::before')
      return { drawn: parseFloat(ring.width), fill: ring.backgroundColor, animation: getComputedStyle(el).animationName, touch: el.offsetWidth }
    })
  const empty = await look(page.locator('.hotspot:not(.filled)').first())
  const filled = await look(page.locator('.hotspot.filled').first())
  expect(empty.drawn).toBeLessThan(filled.drawn)
  expect(empty.fill).not.toBe(filled.fill)
  expect(empty.animation, 'sem pulsar').toBe('none')
  expect(empty.touch).toBe(26)
  expect(filled.touch).toBe(26)
  expect(appErrors(errors)).toEqual([])
})

test.describe('edição na região ampliada', () => {
  test('arrastar um ponto entre os outros o move junto com o cursor', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    const point = page.locator('.pt').nth(2) // central: fica dentro do enquadramento do zoom
    const before = await fractionOf(point)
    const inner = await page.locator('.stage-inner').boundingBox()

    const drop = await dragBy(page, point, 25, 0)
    await settled(page)

    const after = await fractionOf(point)
    expect(after.x - before.x).toBeCloseTo(25 / inner.width, 2)
    const box = await point.boundingBox()
    expect(Math.hypot(box.x + box.width / 2 - drop.x, box.y + box.height / 2 - drop.y), 'distância do ponto ao cursor (px)').toBeLessThan(6)
    await expect(unsavedNote(page)).toBeVisible()
    expect(appErrors(errors)).toEqual([])
  })

  test('ao arrastar um ponto para fora do enquadramento ele continua sob o cursor', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    const point = page.locator('.pt').nth(2)
    const before = await fractionOf(point)

    const drop = await dragBy(page, point, 0, 60)
    await settled(page)

    const after = await fractionOf(point)
    expect(after.y).toBeGreaterThan(before.y)
    const box = await point.boundingBox()
    const distance = Math.hypot(box.x + box.width / 2 - drop.x, box.y + box.height / 2 - drop.y)
    measure('Testa, arraste vertical de 60 px: ponto a', distance, 'px do cursor')
    expect(distance, 'distância do ponto ao cursor depois de soltar (px)').toBeLessThan(6)
    expect(appErrors(errors)).toEqual([])
  })

  test('arrastar o único ponto de uma região o deixa sob o cursor', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Têmporas')
    const point = page.locator('.pt').first()
    const before = await fractionOf(point)

    const drop = await dragBy(page, point, 60, 30)
    await settled(page)

    const after = await fractionOf(point)
    expect(after.x).toBeGreaterThan(before.x)
    const box = await point.boundingBox()
    const distance = Math.hypot(box.x + box.width / 2 - drop.x, box.y + box.height / 2 - drop.y)
    measure('Têmporas, arraste de 60x30 px: ponto a', distance, 'px do cursor')
    expect(distance, 'distância do ponto ao cursor depois de soltar (px)').toBeLessThan(6)
    expect(appErrors(errors)).toEqual([])
  })

  test('remover tira a linha e o ponto; sem pontos a região avisa e o hotspot do lado some', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    await plus(page, 0).click()
    await expect(summary(page, 'Total de ml')).toHaveText('0,2 ml')
    await page.getByRole('button', { name: 'Remover ponto 1' }).click()
    await expect(page.locator('.prow')).toHaveCount(4)
    await expect(page.locator('.pt')).toHaveCount(4)
    await expect(page.locator('.pname').first()).toHaveText('Frontal medial D')
    await expect(summary(page, 'Total de ml')).toHaveText('0 ml')
    await backToOverview(page).click()

    await openRegion(page, 'Têmporas')
    await page.getByRole('button', { name: 'Remover ponto 1' }).click()
    await expect(page.locator('.prow')).toHaveCount(0)
    await expect(page.getByText('Nenhum ponto nesta região')).toBeVisible()
    await backToOverview(page).click()
    await expect(page.locator('.hotspot')).toHaveCount(34)
    expect(appErrors(errors)).toEqual([])
  })
})

test.describe('salvar e recarregar', () => {
  test('quantidades persistem e os pontos do modelo têm point_key; o adicionado à mão não', async ({ page }) => {
    const { errors, api, patient } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    await plus(page, 0).click()
    await amountInput(page, 1).fill('0.5')
    await tapStage(page, 0.2, 0.62)
    await treatmentButton(page, 'Preenchimento').click()
    await expect(page.locator('.prow')).toHaveCount(6)
    await expect(summary(page, 'Total de ml')).toHaveText('0,9 ml')

    await saveButton(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Plano salvo' })).toBeVisible()
    await expect(unsavedNote(page)).toHaveCount(0)

    await page.reload()
    await expect(page.locator('.hotspot')).toHaveCount(35)
    await expect(summary(page, 'Total de ml')).toHaveText('0,9 ml')
    await expect(summary(page, 'Número de áreas')).toHaveText('1 área')
    await expect(unsavedNote(page)).toHaveCount(0)
    await openRegion(page, 'Testa')
    await expect(page.locator('.prow')).toHaveCount(6)
    await expect(amountInput(page, 0)).toHaveValue('0,2')
    await expect(amountInput(page, 1)).toHaveValue('0,5')
    await expect(amountInput(page, 5)).toHaveValue('0,2')
    await expect(page.locator('.pname')).toHaveCount(5)

    const [summaryRow] = await api.get(`/patients/${patient.id}/plans`)
    const plan = await api.get(`/plans/${summaryRow.id}`)
    expect(plan.totals.total_ml).toBeCloseTo(0.9)
    const byHand = plan.points.filter((p) => p.point_key === '')
    expect(byHand).toHaveLength(1)
    expect(byHand[0]).toMatchObject({ region: 'testa', amount: 0.2 })
    expect(plan.points.filter((p) => p.point_key !== '')).toHaveLength(MODEL_TEMPLATE.length)
    expect(appErrors(errors)).toEqual([])
  })

  test('pontos removidos de uma região continuam removidos depois de recarregar', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Mento')
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Remover ponto 1' }).click()
    await expect(page.locator('.prow')).toHaveCount(0)
    await saveButton(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Plano salvo' })).toBeVisible()
    await backToOverview(page).click()
    await expect(page.locator('.hotspot')).toHaveCount(34)

    await page.reload()
    // Região sem ponto não tem hotspot: o Mento não volta, e as outras 18 seguem com os pontos salvos.
    await expect(page.locator('.hotspot[aria-label^="Mento"]')).toHaveCount(0)
    await expect(page.locator('.hotspot')).toHaveCount(34)
    expect(appErrors(errors)).toEqual([])
  })
})

test.describe('plano antigo', () => {
  test('abre como foi salvo, sem regiões acrescentadas e sem marcar alteração', async ({ page }) => {
    const { errors } = await openWithPlan(page, [
      { region: 'testa', treatment: 'botox', x: 0.44, y: 0.23, amount: 4 },
      { region: 'testa', treatment: 'botox', x: 0.56, y: 0.23, amount: 3 },
    ])
    await expect(page.locator('.hotspot')).toHaveCount(1)
    await expect(regionSpot(page, 'Testa', '7 U')).toBeVisible()
    await expect(summary(page, 'Total de unidades')).toHaveText('7 U')
    await expect(summary(page, 'Número de áreas')).toHaveText('1 área')
    await expect(unsavedNote(page)).toHaveCount(0)

    await openRegion(page, 'Testa')
    await expect(page.locator('.prow')).toHaveCount(2)
    await expect(amountInput(page, 0)).toHaveValue('4')
    await expect(page.locator('.pname')).toHaveCount(0)
    await page.getByLabel('Ir para região').selectOption({ label: 'Boca (lábios)' })
    await expect(page.locator('.stage-toolbar strong')).toHaveText('Boca (lábios)')
    await expect(page.locator('.prow')).toHaveCount(0)
    await expect(unsavedNote(page)).toHaveCount(0)
    expect(appErrors(errors)).toEqual([])
  })
})

for (const { width, height } of [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
]) {
  test.describe(`layout em ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })

    test('hotspots afastados, dentro do palco, clicáveis e sem rolagem horizontal', async ({ page }) => {
      const { errors } = await openWithEveryPosition(page)
      await page.screenshot({ path: shot(`hotspots-vazio-${width}x${height}.png`), fullPage: true })
      const stage = await stageRect(page)
      const spots = await rectsOf(page, '.hotspot')
      expect(spots).toHaveLength(35)

      let closest = { distance: Infinity }
      for (let i = 0; i < spots.length; i++) {
        for (let j = i + 1; j < spots.length; j++) {
          const distance = Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y)
          if (distance < closest.distance) closest = { distance, a: spots[i].name, b: spots[j].name }
        }
      }
      measure(`${width}x${height}: palco`, stage.right - stage.left, 'x', stage.bottom - stage.top, 'menor distância', closest)
      expect(closest.distance, `${closest.a} e ${closest.b}`).toBeGreaterThanOrEqual(26)
      expect(outside(spots, stage)).toEqual([])

      const overflow = await horizontalOverflow(page)
      expect.soft(overflow.scroll, overflow.offenders).toBeLessThanOrEqual(overflow.viewport)

      const hotspots = page.locator('.hotspot')
      for (let i = 0; i < 35; i++) await hotspots.nth(i).click({ trial: true, timeout: 3000 })
      expect(appErrors(errors)).toEqual([])
    })

    test('com todas as regiões preenchidas, os rótulos fixos não se sobrepõem', async ({ page }) => {
      const { errors } = await openWithPlan(page, everyRegionFilled())
      await expect(page.locator('.hotspot')).toHaveCount(35)
      await expect(page.locator('.hotspot.filled')).toHaveCount(35)
      await page.screenshot({ path: shot(`rotulos-preenchido-${width}x${height}.png`), fullPage: true })
      await page.locator('.stage').screenshot({ path: shot(`rotulos-palco-${width}x${height}.png`) })

      const labels = await rectsOf(page, '.hotspot.show-label .hotspot-label')
      measure(`${width}x${height}: rótulos fixos`, labels.length, 'de 35:', labels.map((l) => l.name).join(' | '))
      expect(labels.length, 'pelo menos um rótulo fixo aparece').toBeGreaterThan(0)
      const collisions = []
      for (let i = 0; i < labels.length; i++) {
        for (let j = i + 1; j < labels.length; j++) {
          const [a, b] = [labels[i], labels[j]]
          if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) collisions.push(`${a.name} x ${b.name}`)
        }
      }
      expect(collisions).toEqual([])
      expect(appErrors(errors)).toEqual([])
    })

    test('com todas as regiões preenchidas, nenhum rótulo fixo é cortado pela borda do palco', async ({ page }) => {
      const { errors } = await openWithPlan(page, everyRegionFilled())
      await expect(page.locator('.hotspot.filled')).toHaveCount(35)
      const labels = await rectsOf(page, '.hotspot.show-label .hotspot-label')
      expect(outside(labels, await stageRect(page))).toEqual([])
      expect(appErrors(errors)).toEqual([])
    })

    test('com todas as regiões preenchidas, rótulo fixo e hotspot de outra região não se cobrem', async ({ page }) => {
      const { errors } = await openWithPlan(page, everyRegionFilled())
      await expect(page.locator('.hotspot.filled')).toHaveCount(35)
      const spots = await rectsOf(page, '.hotspot')
      const labels = await rectsOf(page, '.hotspot.show-label .hotspot-label')
      const covered = labels.flatMap((label) =>
        spots
          .filter((spot) => label.left < spot.x && spot.x < label.right && label.top < spot.y && spot.y < label.bottom)
          .map((spot) => `${label.name} x ${spot.name.split(':')[0]}`),
      )
      measure(`${width}x${height}: rótulo e hotspot sobrepostos`, covered.length, covered.join(' | '))
      expect(covered).toEqual([])
      expect(appErrors(errors)).toEqual([])
    })

    test('plano típico: toda região preenchida tem rótulo legível, sem cobrir outra preenchida', async ({ page }) => {
      const { errors } = await openWithPlan(page, planWithAmountsIn('boca', 'glabela', 'malar', 'nasolabial', 'mento'))
      await expect(page.locator('.hotspot.filled')).toHaveCount(7)
      if (width > 1000) await expect(page.locator('.hotspot.filled.show-label')).toHaveCount(7)

      const spots = await rectsOf(page, '.hotspot.filled')
      const labels = await rectsOf(page, '.hotspot.show-label .hotspot-label')
      expect(labels.length, 'pelo menos um rótulo fixo aparece').toBeGreaterThan(0)
      const covered = labels.flatMap((label) =>
        spots
          .filter((spot) => label.left < spot.x && spot.x < label.right && label.top < spot.y && spot.y < label.bottom)
          .map((spot) => `${label.name} x ${spot.name.split(':')[0]}`),
      )
      expect(covered).toEqual([])

      // Pintar por cima: posição certa não basta se o hotspot vazio ou o ponto ficarem na frente do texto.
      const zIndex = (locator) => locator.evaluate((el) => Number(getComputedStyle(el).zIndex))
      const label = await zIndex(page.locator('.hotspot.show-label').first())
      expect(label, 'acima de hotspot sem rótulo').toBeGreaterThan(await zIndex(page.locator('.hotspot:not(.show-label)').first()))
      expect(label, 'acima dos pontos').toBeGreaterThan(await zIndex(page.locator('.dot').first()))
      await page.locator('.stage').screenshot({ path: shot(`rotulos-tipico-${width}x${height}.png`) })
      expect(appErrors(errors)).toEqual([])
    })

    test('região ampliada não cria rolagem horizontal e mantém os controles na tela', async ({ page }) => {
      const { errors } = await openWithEveryPosition(page)
      await openRegion(page, 'Periorbital (pés de galinha)')
      await page.screenshot({ path: shot(`zoom-periorbital-${width}x${height}.png`), fullPage: true })
      const overflow = await horizontalOverflow(page)
      expect.soft(overflow.scroll, overflow.offenders).toBeLessThanOrEqual(overflow.viewport)
      for (const name of ['Todas as regiões', 'Lado direito', 'Lado esquerdo']) {
        await expect.soft(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
      }
      await expect.soft(treatmentButton(page, 'Botox'), 'tratamentos do ponto, na tela').toBeInViewport({ ratio: 1 })
      const strip = await pointPicker(page).boundingBox()
      const frame = await stageRect(page)
      expect.soft(strip.x >= frame.left - 0.5 && strip.x + strip.width <= frame.right + 0.5, 'faixa de tratamentos dentro da imagem').toBe(true)
      expect(appErrors(errors)).toEqual([])
    })
  })
}

test.describe('marcar como aplicado', () => {
  test('baixa o lote, trava o plano e "Novo plano a partir deste" destrava', async ({ page }) => {
    let lot
    // O lote existe antes de a tela abrir: a lista de lotes é carregada junto com o plano.
    const { errors, api, patient } = await openWithEveryPosition(page, {
      before: async ({ api }) => {
        const product = await api.post('/inventory/products', { brand: 'Marca E2E', name: 'Ácido hialurônico', kind: 'preenchedor', unit: 'ml' })
        lot = await api.post('/inventory/lots', { product_id: product.id, number: 'L-E2E', expires_on: '2099-12-31', quantity: 10 })
      },
    })

    await openRegion(page, 'Testa')
    await plus(page, 0).click()
    await page.getByLabel('Lote (opcional)').selectOption(String(lot.id))
    await saveButton(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Plano salvo' })).toBeVisible()

    await page.getByRole('button', { name: 'Marcar como aplicado' }).click()
    const dialog = page.getByRole('dialog', { name: 'Marcar como aplicado' })
    await dialog.getByRole('button', { name: 'Marcar como aplicado' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('.planner-status')).toContainText('Aplicado em')
    await expect(page.getByRole('status').filter({ hasText: 'Aplicado. 1 baixa(s) no estoque' })).toBeVisible()

    const lots = await api.get('/inventory/lots?available=true')
    expect(lots.find((l) => l.id === lot.id).balance).toBeCloseTo(9.8)
    await expect(saveButton(page), 'plano travado não oferece salvar').toHaveCount(0)

    await page.getByRole('button', { name: 'Novo plano a partir deste' }).click()
    await expect(saveButton(page)).toBeEnabled()
    await expect(unsavedNote(page)).toBeVisible()
    await saveButton(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Plano salvo' })).toBeVisible()

    const plans = await api.get(`/patients/${patient.id}/plans`)
    expect(plans).toHaveLength(2)
    expect(plans[0].applied_at).toBeNull()
    const copy = await api.get(`/plans/${plans[0].id}`)
    expect(copy.points.every((p) => p.lot_id === null)).toBeTruthy()
    expect(appErrors(errors)).toEqual([])
  })

  test('plano aplicado não deixa editar os pontos na tela', async ({ page }) => {
    const { errors } = await openWithPlan(page, everyRegionFilled(), { apply: true })
    await expect(page.locator('.planner-status')).toContainText('Plano travado')
    await expect(saveButton(page)).toHaveCount(0)
    await openRegion(page, 'Testa')
    await expect.soft(plus(page, 0), 'botão de aumentar num plano travado').toBeDisabled()
    await expect.soft(amountInput(page, 0), 'campo de quantidade num plano travado').toBeDisabled()
    await expect.soft(page.getByRole('button', { name: 'Remover ponto 1' }), 'remover ponto num plano travado').toBeDisabled()
    await expect.soft(page.locator('.hud-bottom'), 'painel do ponto num plano travado').toHaveCount(0)
    const point = page.locator('.pt').first()
    const before = await fractionOf(point)
    await dragBy(page, point, 25, 25)
    expect.soft(await fractionOf(point), 'arrastar ponto num plano travado').toEqual(before)
    expect(appErrors(errors)).toEqual([])
  })
})

test.describe('lote novo pelo planejamento', () => {
  const chosenLot = (page) => page.getByLabel('Lote (opcional)').locator('option:checked')
  const newLotDialog = (page) => page.getByRole('dialog', { name: 'Novo lote' })

  test('toxina sem estoque: produto e lote criados aqui, salvos no plano, baixados ao aplicar e rastreados', async ({ page }) => {
    const { errors, patient } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    await treatmentButton(page, 'Botox').click()
    await expect(amountInput(page, 0)).toHaveValue('2')
    await page.getByRole('button', { name: 'Novo lote' }).click()

    const dialog = newLotDialog(page)
    await expect(dialog.getByLabel('Produto')).toHaveValue('novo')
    await expect(dialog.getByLabel('Tipo').locator('option')).toHaveText(['Toxina'])
    await dialog.getByLabel('Marca', { exact: true }).fill('Marca E2E')
    await dialog.getByLabel('Nome').fill('Toxina botulínica')
    await dialog.getByLabel('Número do lote').fill('BTX-01')
    await dialog.getByLabel('Validade').fill('2099-06-30')
    await dialog.getByLabel('Quantidade (U)').fill('50')
    await dialog.getByRole('button', { name: 'Salvar lote' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(chosenLot(page)).toHaveText('Marca E2E Toxina botulínica, lote BTX-01, validade 30/06/2099, saldo de 50 U')
    await expect(unsavedNote(page)).toBeVisible()

    await saveButton(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Plano salvo' })).toBeVisible()
    await page.reload()
    await expect(page.locator('.hotspot')).toHaveCount(35)
    await openRegion(page, 'Testa')
    await expect(chosenLot(page)).toContainText('lote BTX-01')

    await page.getByRole('button', { name: 'Marcar como aplicado' }).click()
    const confirm = page.getByRole('dialog', { name: 'Marcar como aplicado' })
    await confirm.getByRole('button', { name: 'Marcar como aplicado' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Aplicado. 1 baixa(s) no estoque' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Novo lote' })).toHaveCount(0)

    await page.goto(`/pacientes/${patient.id}/prontuario`)
    await expect(page.locator('tr').filter({ hasText: 'BTX-01' })).toContainText('30/06/2099')
    await page.goto('/estoque')
    await expect(page.locator('tr').filter({ hasText: 'BTX-01' })).toContainText('48 U') // 50 U menos a dose de 2 U do ponto
    expect(appErrors(errors)).toEqual([])
  })

  test('ml com produto do estoque: recusa validade vencida e número repetido, e cria o lote nesse produto', async ({ page }) => {
    const { errors, api } = await openWithEveryPosition(page)
    const product = await api.post('/inventory/products', { brand: 'Marca ML', name: 'Ácido hialurônico', kind: 'preenchedor', unit: 'ml' })
    await api.post('/inventory/products', { brand: 'Marca U', name: 'Toxina', kind: 'toxina', unit: 'U' })
    await api.post('/inventory/lots', { product_id: product.id, number: 'AH-01', expires_on: '2099-12-31', quantity: 1 })
    await openRegion(page, 'Testa')
    await plus(page, 0).click()
    await page.getByRole('button', { name: 'Novo lote' }).click()

    const dialog = newLotDialog(page)
    await expect(dialog.getByLabel('Produto').locator('option')).toHaveText(['Marca ML Ácido hialurônico', 'Novo produto'])
    await expect(dialog.getByLabel('Produto')).toHaveValue(String(product.id))
    await expect(dialog.getByLabel('Marca', { exact: true })).toHaveCount(0)
    await dialog.getByLabel('Número do lote').fill('AH-01')
    await dialog.getByLabel('Validade').fill('2020-01-01')
    await dialog.getByLabel('Quantidade (ml)').fill('2,5')
    const saveLot = dialog.getByRole('button', { name: 'Salvar lote' })
    await saveLot.click()
    await expect(dialog.getByRole('alert')).toContainText('Validade 01/01/2020 já passou')
    await dialog.getByLabel('Validade').fill('2099-12-31')
    await saveLot.click()
    await expect(dialog.getByRole('alert')).toContainText('Já existe um lote com esse número')
    await dialog.getByLabel('Número do lote').fill('AH-02')
    await saveLot.click()
    await expect(dialog).toHaveCount(0)
    await expect(chosenLot(page)).toHaveText('Marca ML Ácido hialurônico, lote AH-02, validade 31/12/2099, saldo de 2,5 ml')
    // O select fechado corta o texto em tela estreita; o lote escolhido aparece inteiro logo abaixo.
    await expect(page.locator('.lot-picked')).toHaveText('Marca ML Ácido hialurônico, lote AH-02, validade 31/12/2099, saldo de 2,5 ml')
    await expect(unsavedNote(page)).toBeVisible()

    expect(await api.get('/inventory/products')).toHaveLength(2)
    const lots = await api.get('/inventory/lots')
    expect(lots).toHaveLength(2)
    expect(lots.find((l) => l.number === 'AH-02')).toMatchObject({ product_id: product.id, balance: 2.5 })
    expect(appErrors(errors).filter((line) => !line.includes('status of 409'))).toEqual([])
  })
})

test.describe('celular (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('escolher um ponto na lista não rola a página de volta para o rosto', async ({ page }) => {
    const { errors } = await openWithEveryPosition(page)
    await openRegion(page, 'Testa')
    await page.waitForTimeout(500) // a rolagem suave ao abrir a região termina
    const top = (locator) => locator.evaluate((el) => el.getBoundingClientRect().top)

    // Primeiro toque: a linha escolhida fica onde estava na tela.
    await row(page, 4).locator('.badge').scrollIntoViewIfNeeded()
    const rowTop = await top(row(page, 4))
    await row(page, 4).locator('.badge').click()
    await expect(row(page, 4)).toHaveClass(/selected/)
    await page.waitForTimeout(600)
    // O detalhe da linha de cima fecha e a linha pode subir; descer seria a página voltando para o rosto.
    expect((await top(row(page, 4))) - rowTop, 'a linha não desceu na tela (px)').toBeLessThan(40)

    // Segundo toque, com o detalhe aberto abaixo: nada acima muda de altura, então a rolagem não pode diminuir.
    await row(page, 3).locator('.badge').scrollIntoViewIfNeeded()
    const scrolled = await page.evaluate(() => window.scrollY)
    await row(page, 3).locator('.badge').click()
    await expect(row(page, 3)).toHaveClass(/selected/)
    await page.waitForTimeout(600)
    expect(await page.evaluate(() => window.scrollY), 'a página não voltou para cima').toBeGreaterThanOrEqual(scrolled)
    await expect(page.getByText('Técnica', { exact: true })).toBeInViewport()
    expect(appErrors(errors)).toEqual([])
  })
})
