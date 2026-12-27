import { expect, test } from '@playwright/test'
import { PHONE, collectPageErrors } from './helpers.js'

const BEATS = ['Quem vem, em ordem.', 'A alergia aparece antes de a pessoa sentar.', 'O que falta assinar, com o atalho ao lado.']

/** Rola até a fração `p` do trecho em que a seção fica presa. */
const pin = (section, p) =>
  section.evaluate((el, at) => {
    const box = el.getBoundingClientRect()
    window.scrollTo(0, box.top + window.scrollY + at * (box.height - window.innerHeight))
  }, p)
/** Largura dos algarismos, e não a da coluna em que eles estão. */
const inkWidth = (locator) =>
  locator.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return range.getBoundingClientRect().width
  })
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

test('a câmera para nas três frases da tela Hoje, uma de cada vez', async ({ page }) => {
  const errors = collectPageErrors(page)
  await page.goto('/')
  const day = page.locator('#dia')
  await expect(day.getByRole('listitem')).toHaveText(BEATS)
  for (const [i, p] of [0.26, 0.48, 0.69].entries()) {
    await pin(day, p)
    for (const [j, text] of BEATS.entries()) await expect(day.getByText(text)).toHaveCSS('opacity', i === j ? '1' : '0')
    await expect(day.getByText(BEATS[i])).toBeInViewport({ ratio: 1 })
  }
  await pin(day, 1)
  await expect(day.getByRole('img', { name: /Agenda do dia no celular/ })).toBeInViewport({ ratio: 1 })
  await expect(day.getByRole('img', { name: /^Tela Hoje/ })).toBeInViewport({ ratio: 1 })
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})

for (const [width, height] of [[1440, 900], [820, 1180], [390, 664], [320, 568]]) {
  test(`em ${width}×${height}, a etiqueta da alergia não passa da nitidez e o fim mostra a tela inteira`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const day = page.locator('#dia')
    await pin(day, 0.48)
    await expect(day.getByText(BEATS[1])).toHaveCSS('opacity', '1')
    const tag = await day.locator('.lp-today-piece.tag').boundingBox()
    expect(tag.width / 220).toBeLessThan(0.7) // px de tela por px da captura; a etiqueta tem 220

    await pin(day, 1)
    const phone = day.getByRole('img', { name: /Agenda do dia no celular/ })
    await expect(phone).toBeInViewport({ ratio: 1 })
    await expect(day.locator('.lp-today-phone')).toHaveCSS('transform', /^matrix\(1, 0, 0, 1, 0, 0\)$/)
    const agenda = await phone.boundingBox()
    const today = await day.getByRole('img', { name: /^Tela Hoje/ }).boundingBox()
    // A agenda só encosta na faixa de baixo ou no canto direito, onde a captura não tem nada escrito.
    expect(agenda.y > today.y + today.height * 0.86 || agenda.x > today.x + today.width * 0.94).toBe(true)
  })
}

test('o cronômetro da oclusão corre com a rolagem, igual no cartaz e no celular', async ({ page }) => {
  await page.goto('/')
  const section = page.getByRole('region', { name: 'Suspeita de oclusão? O protocolo abre com um toque.' })
  const clocks = section.locator('.figure')
  await pin(section, 0)
  await expect(clocks).toHaveText(['00:00', '00:00'])
  const width = await inkWidth(clocks.first())
  await pin(section, 0.5)
  await expect(clocks.first()).toHaveText(/^01:\d\d$/)
  await pin(section, 1)
  await expect(clocks).toHaveText(['03:20', '03:20'])
  expect(await inkWidth(clocks.first())).toBeCloseTo(width, 1)
})

test('em notebook baixo, o celular da oclusão para abaixo do cabeçalho', async ({ page }) => {
  await page.goto('/')
  for (const [width, height] of [[1440, 900], [1366, 768], [1280, 720], [1024, 620]]) {
    await page.setViewportSize({ width, height })
    const section = page.locator('.lp-occlusion')
    await pin(section, 0.7)
    const phone = section.locator('.lp-occlusion-phone')
    await expect(phone).toHaveCSS('transform', /^matrix\(1, 0, 0, 1, 0, 0\)$/)
    const box = await phone.boundingBox()
    const panel = await page.locator('.lp-top').evaluate((el) => el.offsetHeight - parseFloat(getComputedStyle(el, '::before').bottom))
    expect(box.y, `${width}x${height}`).toBeGreaterThan(panel + 8)
    expect(box.y + box.height, `${width}x${height}`).toBeLessThan(height)
  }
})

for (const [name, viewport] of [['no computador', { width: 1440, height: 900 }], ['no celular', PHONE.viewport]]) {
  test(`com movimento reduzido, as seções são comuns ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    const day = page.locator('#dia')
    expect((await day.boundingBox()).height).toBeLessThan(viewport.height * 2)
    for (const text of BEATS) await expect(day.getByText(text)).toHaveCSS('opacity', '1')
    const clock = page.locator('.lp-occlusion-clock')
    await clock.scrollIntoViewIfNeeded()
    await expect(clock).toHaveText('03:20')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
  })
}

test('com o celular deitado, as seções não prendem e o cronômetro fica em 03:20', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 })
  await page.goto('/')
  const clock = page.locator('.lp-occlusion-clock')
  await clock.scrollIntoViewIfNeeded()
  await expect(clock).toHaveText('03:20')
  await expect(page.locator('.lp-today-stage')).toHaveCSS('position', 'relative')
  expect(await sideways(page)).toBeLessThanOrEqual(0)
})

test.describe('no celular', () => {
  test.use(PHONE)
  test('cada frase e o recorte dela cabem na tela, sem rolar de lado', async ({ page }) => {
    await page.goto('/')
    const day = page.locator('#dia')
    for (const [i, p] of [0.26, 0.48, 0.69].entries()) {
      await pin(day, p)
      await expect(day.getByText(BEATS[i])).toHaveCSS('opacity', '1')
      await expect(day.getByText(BEATS[i])).toBeInViewport({ ratio: 1 })
    }
    const occlusion = page.locator('.lp-occlusion')
    await pin(occlusion, 0.5)
    await expect(occlusion.getByText(/^O cronômetro começa na hora/)).toBeInViewport({ ratio: 1 })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
  })
})
