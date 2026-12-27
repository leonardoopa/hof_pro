import { expect, test } from '@playwright/test'
import { SPOTS } from '../src/landing/journey.js'
import { project } from '../src/landing/portrait/geometry.js'
import { PHONE, toScene } from './helpers.js'

const scene = (page, id) => page.locator(`[data-scene="${id}"]`)
const spots = (page) => page.getByRole('group', { name: 'Pontos do rosto' })
const poseOf = async (page) => JSON.parse(await page.locator('.lp-stage').getAttribute('data-pose'))
const choose = (page, treatment) => page.getByRole('button', { name: treatment, exact: true }).click()

async function clear(page) {
  for (const treatment of ['Botox', 'Preenchimento']) {
    await choose(page, treatment)
    const marked = spots(page).getByRole('button', { name: new RegExp(`, ${treatment}$`) })
    while (await marked.count()) await marked.first().press('Enter')
  }
}

/** Os 16 lugares, alternando os quatro tratamentos. */
async function fill(page) {
  await clear(page)
  for (const [i, treatment] of ['Botox', 'Preenchimento', 'Bioestimulador', 'Skinbooster'].entries()) {
    await choose(page, treatment)
    for (const { name } of SPOTS.filter((_, at) => at % 4 === i)) await spots(page).getByRole('button', { name, exact: true }).press('Enter')
  }
  await expect(spots(page).locator('[aria-pressed="true"]')).toHaveCount(16)
}

/** Cada texto e cada peça da cena, com o lugar que ocupa na tela. */
const boxesOf = (page, id) =>
  scene(page, id).evaluate((el) => {
    const seen = [...el.querySelectorAll('h2, h2 + p, .lp-piece, .lp-note, .lp-next, .lp-ruler, .lp-total b, .lp-thirds span, blockquote, figcaption, .lp-scene-body > ul > li')]
    return seen
      // O ponto do último dia passa meio corpo da régua: ela não conta como texto cortado.
      .map((item) => ({ text: item.textContent.slice(0, 40), wide: item.matches('.lp-ruler, span') ? 0 : item.scrollWidth - item.clientWidth, ...item.getBoundingClientRect().toJSON() }))
      .filter((box) => box.width > 1 && box.height > 1)
  })
const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1

test('o total corre até R$ 1.650,00 e quem ouve recebe só o valor final', async ({ page }) => {
  await page.goto('/')
  const total = scene(page, 'orcamento').locator('.lp-total b')
  const running = total.locator('[aria-hidden]')
  await expect(total).toContainText('Total: R$ 1.650,00')
  await expect(running).toHaveText('R$ 0,00')
  await toScene(page, 'orcamento', 0.55)
  await expect(running).toHaveText(/^R\$ \d{3},00$/)
  await toScene(page, 'orcamento', 0.8)
  await expect(running).toHaveText('R$ 1.650,00')
})

test('as linhas dos terços ficam presas ao rosto', async ({ page }) => {
  for (const size of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }, { width: 390, height: 664 }]) {
    await page.setViewportSize(size)
    await page.goto('/')
    await toScene(page, 'orcamento', 0.85)
    await expect(async () => {
      const pose = await poseOf(page)
      const lines = await page.locator('.lp-thirds path').evaluateAll((paths) => paths.map((path) => path.getPointAtLength(path.getTotalLength() / 2).y))
      ;[0.228, 0.43, 0.655, 0.876].forEach((y, i) => expect(Math.abs(lines[i] - project(0.496, y, pose, size).y)).toBeLessThan(2))
    }).toPass({ timeout: 3000 })
    const [text, ...names] = await scene(page, 'orcamento').evaluate((el) => [el.querySelector('h2'), ...el.querySelectorAll('.lp-thirds span')].map((item) => item.getBoundingClientRect().toJSON()))
    for (const name of names) expect(overlap(name, text)).toBe(false)
  }
})

test('os dias correm e param no retorno mais próximo', async ({ page }) => {
  await page.goto('/')
  const long = (days) =>
    page.evaluate((n) => {
      const date = new Date()
      date.setDate(date.getDate() + n)
      return date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
    }, days)
  const day = scene(page, 'retorno').locator('.lp-next b').first()
  await toScene(page, 'retorno', 0.3)
  await expect(day).toHaveText(await long(0))
  await toScene(page, 'retorno', 0.8)
  await expect(day).toHaveText(await long(120))
  await expect(scene(page, 'retorno')).toContainText('Pronta para você enviar.')
  await expect(scene(page, 'retorno').getByRole('button')).toHaveCount(0)
})

for (const size of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }]) {
  test(`em ${size.width}x${size.height} a ficha é simétrica e não cobre olhos, nariz nem boca`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.goto('/')
    await toScene(page, 'ficha', 1)
    const [points, lots, term, back, total] = await page.locator('.lp-piece').evaluateAll((pieces) => pieces.map((piece) => piece.getBoundingClientRect().toJSON()))
    for (const [left, right] of [[points, lots], [term, back]]) {
      expect(Math.abs(left.left + right.right - size.width)).toBeLessThan(3)
      expect(Math.abs(left.right + right.left - size.width)).toBeLessThan(3)
      expect(Math.abs(left.top - right.top)).toBeLessThan(2)
      expect(Math.abs(left.bottom - right.bottom)).toBeLessThan(2)
    }
    expect(Math.abs(total.left + total.right - size.width)).toBeLessThan(3)

    // Do canto de uma sobrancelha ao da outra, e dela até o lábio de baixo.
    const pose = await poseOf(page)
    const [from, to] = [project(0.31, 0.41, pose, size), project(0.68, 0.8, pose, size)]
    const face = { left: from.x, top: from.y, right: to.x, bottom: to.y }
    for (const piece of [points, lots, term, back, total]) {
      expect(overlap(piece, face)).toBe(false)
      expect(piece.top >= 84 && piece.bottom <= size.height && piece.left >= 0 && piece.right <= size.width).toBe(true)
    }
  })
}

test('as peças nascem nos pontos marcados', async ({ page }) => {
  await page.goto('/')
  await toScene(page, 'ficha', 0.31)
  const [piece, spot] = [page.locator('.lp-piece').first(), spots(page).getByRole('button', { name: 'Testa, medial direita, Botox' })]
  const [a, b] = [await piece.boundingBox(), await spot.boundingBox()]
  expect(Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2)).toBeLessThan(20)
})

for (const size of [PHONE.viewport, { width: 820, height: 1180 }]) {
  test(`em ${size.width}x${size.height} a lista da ficha se monta sem cobrir o título nem outra peça`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.goto('/')
    for (const t of [0.42, 0.5, 0.6, 0.7]) {
      await toScene(page, 'ficha', t)
      const [title, ...pieces] = await scene(page, 'ficha').evaluate((el) =>
        [el.querySelector('h2'), ...el.querySelectorAll('.lp-piece')]
          .filter((item) => Number(getComputedStyle(item).opacity) > 0.02)
          .map((item) => ({ text: item.textContent.slice(0, 20), ...item.getBoundingClientRect().toJSON() })),
      )
      expect(pieces.length, `peças à vista em ${t}`).toBeGreaterThan(0)
      const all = [title, ...pieces]
      all.forEach((box, i) => all.slice(i + 1).forEach((other) => expect(overlap(box, other), `${t}: ${box.text} e ${other.text}`).toBe(false)))
    }
  })
}

test('em tela larga a nota da ficha é uma frase só, centralizada sob o total', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await toScene(page, 'ficha', 1)
  const [note, total] = await scene(page, 'ficha').evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el.querySelector('.lp-note'))
    return [range, el.querySelector('.lp-piece.total')].map((item) => item.getBoundingClientRect().toJSON())
  })
  expect(note.width).toBeLessThan(400)
  expect(Math.abs(note.left + note.right - 1440)).toBeLessThan(3)
  expect(note.top).toBeGreaterThanOrEqual(total.bottom)
  expect(note.bottom).toBeLessThanOrEqual(900)
})

test('com um ponto só, a ficha fala no singular', async ({ page }) => {
  await page.goto('/')
  await clear(page)
  await choose(page, 'Botox')
  await spots(page).getByRole('button', { name: 'Mento, pogônio' }).press('Enter')
  await expect(scene(page, 'ficha').getByRole('heading', { level: 2 })).toHaveText('Tudo isso saiu de 1 ponto no rosto.')
  await expect(scene(page, 'ficha')).toContainText('Lote baixado')
  await expect(scene(page, 'ficha')).toContainText('R$ 450,00')
})

test('sem pontos, a ficha convida a marcar', async ({ page }) => {
  await page.goto('/')
  await clear(page)
  await expect(scene(page, 'ficha').getByRole('heading', { level: 2 })).toHaveText('Marque um ponto no rosto e a ficha se monta aqui.')
  await expect(page.locator('.lp-piece')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText('0 pontos')
})

test.describe('com 16 pontos e 4 tratamentos', () => {
  test.use(PHONE)
  for (const size of [PHONE.viewport, { width: 320, height: 568 }, { width: 1024, height: 768 }]) {
    test(`tudo cabe em ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto('/')
      await fill(page)
      for (const id of ['orcamento', 'retorno', 'ficha']) {
        await toScene(page, id, 0.88)
        await expect(scene(page, id)).toHaveCSS('opacity', '1')
        const boxes = await boxesOf(page, id)
        expect(boxes.length).toBeGreaterThan(5)
        for (const [i, box] of boxes.entries()) {
          expect(box.top >= 68 && box.bottom <= size.height && box.left >= 0 && box.right <= size.width, `${id}: ${box.text} cabe`).toBe(true)
          expect(box.wide, `${id}: ${box.text} sem corte`).toBeLessThanOrEqual(1)
          for (const other of boxes.slice(i + 1)) expect(overlap(box, other), `${id}: ${box.text} e ${other.text}`).toBe(false)
        }
      }
    })
  }
})

test.describe('com movimento reduzido', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })
  test('a ficha aparece montada', async ({ page }) => {
    await page.goto('/')
    await toScene(page, 'ficha', 0.05)
    const early = await page.locator('.lp-piece').evaluateAll((pieces) => pieces.map((piece) => ({ opacity: getComputedStyle(piece).opacity, ...piece.getBoundingClientRect().toJSON() })))
    expect(early.map((piece) => piece.opacity)).toEqual(['1', '1', '1', '1', '1'])
    await toScene(page, 'ficha', 1)
    const late = await page.locator('.lp-piece').evaluateAll((pieces) => pieces.map((piece) => piece.getBoundingClientRect().x))
    expect(early.map((piece) => piece.x)).toEqual(late)
  })
})
