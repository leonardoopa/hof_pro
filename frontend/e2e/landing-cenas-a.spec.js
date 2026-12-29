import { expect, test } from '@playwright/test'
import { SPOTS } from '../src/landing/journey.js'
import { PHONE, collectPageErrors, toScene } from './helpers.js'

const TREATMENTS = ['Botox', 'Preenchimento', 'Bioestimulador', 'Skinbooster']
const EMPTY = 'Marque um ponto no rosto para ver esta etapa.'

const scene = (page, id) => page.locator(`[data-scene="${id}"]`)
const spots = (page) => page.getByRole('group', { name: 'Pontos do rosto' }).getByRole('button')
const pick = (page, treatment) => page.getByRole('button', { name: treatment, exact: true }).click()

/** Marca os 16 lugares, um tratamento depois do outro. */
async function markAll(page) {
  for (const [i, treatment] of TREATMENTS.entries()) {
    await pick(page, treatment)
    for (let at = i; at < SPOTS.length; at += TREATMENTS.length) {
      const label = `${SPOTS[at].name}, ${treatment}`
      if ((await spots(page).nth(at).getAttribute('aria-label')) !== label) await spots(page).nth(at).press('Enter')
      await expect(spots(page).nth(at)).toHaveAttribute('aria-label', label)
    }
  }
}

/** O que passa do palco, o que cobre o título, o texto ou o cabeçalho, e o texto que não cabe na própria caixa. */
const problems = (page, id) =>
  scene(page, id).evaluate((section) => {
    const seen = [...section.querySelectorAll('*')].filter((el) => {
      const box = el.getBoundingClientRect()
      return box.width > 1 && box.height > 1 && !el.closest('svg, .sr-only')
    })
    const name = (el) => `${el.tagName}.${el.className} ${el.textContent.slice(0, 24)}`
    const stage = section.closest('.lp-stage').getBoundingClientRect()
    const cross = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
    const texts = section.querySelectorAll(':scope > h2, :scope > p')
    const header = document.querySelector('.lp-top').getBoundingClientRect()
    const body = seen.filter((el) => el.closest('li, .lp-sheet, .lp-note'))
    const within = ({ left, right, top, bottom }) => left >= stage.left && right <= stage.right && top >= stage.top && bottom <= stage.bottom
    return [
      ...seen.filter((el) => !within(el.getBoundingClientRect())).map((el) => `fora do palco: ${name(el)}`),
      ...[...texts].flatMap((text) => body.filter((el) => cross(el.getBoundingClientRect(), text.getBoundingClientRect())).map((el) => `sobre ${text.tagName}: ${name(el)}`)),
      ...body.filter((el) => cross(el.getBoundingClientRect(), header)).map((el) => `atrás do cabeçalho: ${name(el)}`),
      ...body.filter((el) => el.matches('p, b, li') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline').map((el) => `cortado: ${name(el)}`),
    ]
  })

test('o saldo corre do valor de antes até o de depois', async ({ page }) => {
  const errors = collectPageErrors(page)
  await page.goto('/')
  const now = scene(page, 'estoque').getByRole('listitem').filter({ hasText: 'TX-2291' }).locator('.now')
  await toScene(page, 'estoque', 0.35)
  await expect(now).toHaveText('100 U')
  await expect(scene(page, 'estoque').locator('s')).toHaveText(['100 U', '5 ml'])
  await toScene(page, 'estoque', 0.55)
  await expect(now).toHaveText(/^9[6-9],\d U$/)
  // O leitor de tela não ouve os valores do caminho.
  await expect(scene(page, 'estoque')).toContainText('Saldo antes: 100 U. Saldo depois: 96 U.')
  await toScene(page, 'estoque', 0.8)
  await expect(now).toHaveText('96 U')
  expect(errors).toEqual([])
})

test('os pontos do plano de abertura ficam à vista no estoque, abaixo do cabeçalho', async ({ page }) => {
  await page.goto('/')
  for (const [width, height] of [[1440, 900], [1366, 650], [1024, 768], [820, 1180], [390, 664], [320, 568]]) {
    await page.setViewportSize({ width, height })
    await toScene(page, 'estoque', 0.85)
    const [stage, header] = await Promise.all([page.locator('.lp-stage').boundingBox(), page.locator('.lp-top').boundingBox()])
    const marks = page.locator('.lp-spots [aria-pressed="true"] i')
    await expect(marks).toHaveCount(4)
    for (const mark of await marks.all()) {
      const box = await mark.boundingBox()
      expect(box.y, `${width}x${height}`).toBeGreaterThanOrEqual(header.y + header.height - 10)
      expect(box.x >= stage.x && box.x + box.width <= stage.x + stage.width, `${width}x${height}`).toBe(true)
      const label = await scene(page, 'estoque').getByRole('listitem').first().boundingBox()
      expect(box.x + box.width < label.x || box.y + box.height < label.y, `${width}x${height}: atrás da etiqueta`).toBe(true)
    }
  }
})

test('num salto direto, cada etiqueta sai do seu ponto e o fio termina nela', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [390, 664]]) {
    await page.setViewportSize({ width, height })
    for (const t of [0.1, 0.32, 0.42, 0.5]) {
      await page.goto('/')
      await expect(page.locator('.lp-story')).toBeVisible()
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
      await toScene(page, 'estoque', t)
      const threads = await scene(page, 'estoque').evaluate((section) => {
        const svg = section.closest('.lp-stage').querySelector('.lp-face svg').getBoundingClientRect()
        const away = (box, { x, y }) => Math.hypot(box.left + box.width / 2 - svg.left - x, box.top + box.height / 2 - svg.top - y)
        return [...section.querySelectorAll('[data-thread]')].map((tie) => {
          const path = [...section.closest('.lp-stage').querySelectorAll('.lp-face path')].find((p) => p.style.stroke === `var(--t-${tie.dataset.thread})`)
          return {
            end: away(tie.getBoundingClientRect(), path.getPointAtLength(path.getTotalLength())),
            start: away(tie.closest('li').getBoundingClientRect(), path.getPointAtLength(0)),
          }
        })
      })
      expect(threads).toHaveLength(2)
      for (const { start, end } of threads) {
        expect(end, `${width}x${height}, t ${t}`).toBeLessThanOrEqual(2)
        if (t === 0.1) expect(start, `${width}x${height}, antes de sair do ponto`).toBeLessThanOrEqual(4)
      }
    }
  }
})

test('na saída do estoque os fios somem antes das etiquetas', async ({ page }) => {
  await page.goto('/')
  const threads = () => page.locator('.lp-face path').evaluateAll((all) => all.map((path) => Number(getComputedStyle(path).opacity)))
  const labels = () => scene(page, 'estoque').evaluate((el) => Number(getComputedStyle(el).opacity))
  await toScene(page, 'estoque', 0.7)
  expect(await threads()).toEqual([1, 1, 0, 0])
  for (const t of [0.9, 0.93, 0.96]) {
    await toScene(page, 'estoque', t)
    expect(await threads(), `t ${t}`).toEqual([0, 0, 0, 0])
    expect(await labels(), `t ${t}`).toBeGreaterThan(0.3)
  }
})

test('no tema escuro, o ponto da etiqueta tem a cor do ponto no rosto', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await toScene(page, 'estoque', 0.7)
  const colors = (locator) => locator.evaluateAll((all) => [...new Set(all.map((el) => getComputedStyle(el).backgroundColor))])
  const face = await page.locator('.lp-spots [aria-pressed="true"] i').evaluateAll((all) => [...new Set(all.map((el) => getComputedStyle(el).color))])
  expect(face).toHaveLength(2)
  expect(await colors(scene(page, 'estoque').locator('.product i'))).toEqual(face)
})

test('até 900 px, o título e o texto do termo estão no lugar desde o começo, e a folha não passa por eles', async ({ page }) => {
  await page.goto('/')
  for (const [width, height] of [[390, 664], [820, 1180]]) {
    await page.setViewportSize({ width, height })
    let place
    for (const t of [0.2, 0.26, 0.3, 0.34, 0.38, 0.4, 0.44, 0.5, 0.56, 0.85]) {
      await toScene(page, 'termo', t)
      const now = await scene(page, 'termo').evaluate((section) => {
        const texts = [...section.querySelectorAll(':scope > h2, :scope > p')]
        return {
          opacity: texts.map((el) => Number(getComputedStyle(el).opacity)),
          place: texts.map((el) => Math.round(el.getBoundingClientRect().top - section.getBoundingClientRect().top)),
          gap: texts[0].getBoundingClientRect().top - section.querySelector('.lp-sheet').getBoundingClientRect().bottom,
        }
      })
      const at = `${width}x${height}, t ${t}`
      expect(Math.min(...now.opacity), at).toBeGreaterThan(0.9)
      expect(now.gap, `${at}: folha sobre o título`).toBeGreaterThanOrEqual(0)
      expect(now.place, at).toEqual((place ??= now.place))
    }
  }
})

test('o termo se assina com a rolagem', async ({ page }) => {
  await page.goto('/')
  const strokes = () => scene(page, 'termo').locator('path').evaluateAll((all) => all.map((path) => Number.parseFloat(getComputedStyle(path).strokeDashoffset)))
  await toScene(page, 'termo', 0.4)
  expect(await strokes()).toEqual([1, 1])
  await toScene(page, 'termo', 0.8)
  expect(await strokes()).toEqual([0, 0])
  await expect(scene(page, 'termo').getByRole('listitem')).toHaveText(['Termo de toxina botulínica', 'Termo de preenchimento'])
})

test('sem pontos, as duas cenas dizem o que fazer', async ({ page }) => {
  await page.goto('/')
  for (const treatment of ['Botox', 'Preenchimento']) {
    await pick(page, treatment)
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: new RegExp(`, ${treatment}$`) }).first().press('Enter')
  }
  for (const id of ['estoque', 'termo']) {
    await toScene(page, id, 0.8)
    await expect(scene(page, id).getByText(EMPTY)).toBeInViewport({ ratio: 1 })
    await expect(scene(page, id).getByRole('listitem')).toHaveCount(0)
  }
})

test.describe('no celular', () => {
  test.use(PHONE)
  test('com tudo marcado, as duas cenas cabem no palco', async ({ page }) => {
    await page.goto('/')
    await markAll(page)
    for (const size of [{ width: 390, height: 664 }, { width: 320, height: 568 }]) {
      await page.setViewportSize(size)
      for (const id of ['estoque', 'termo']) {
        await toScene(page, id, 0.85)
        await expect(scene(page, id).getByRole('listitem')).toHaveCount(4)
        await expect(page.locator('.lp-tray')).toBeHidden()
        expect(await problems(page, id), `${id} em ${size.width}`).toEqual([])
      }
    }
  })
})
