import { expect, test } from '@playwright/test'
import { SPOTS } from '../src/landing/journey.js'
import { boxOf, project } from '../src/landing/portrait/geometry.js'
import { SCENES } from '../src/landing/stage/storyline.js'
import { PHONE, collectPageErrors, toScene } from './helpers.js'

const region = (page, name) => page.getByRole('region', { name })
const spot = (page, name) => page.getByRole('group', { name: 'Pontos do rosto' }).getByRole('button', { name })
const poseOf = async (page) => JSON.parse(await page.locator('.lp-stage').getAttribute('data-pose'))
const centerOf = async (locator) => {
  const box = await locator.boundingBox()
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
const marked = (page) => page.getByRole('group', { name: 'Pontos do rosto' }).locator('[aria-pressed="true"]')
/** Tira os quatro pontos com que a página abre. */
async function clear(page) {
  await expect(marked(page)).toHaveCount(4)
  for (const treatment of ['Botox', 'Preenchimento']) {
    await page.getByRole('button', { name: treatment, exact: true }).click()
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: new RegExp(`, ${treatment}$`) }).first().press('Enter')
  }
}
/** Toca no lugar em que o botão está, sem passar por ele: é o que o dedo faz. */
async function tap(page, name) {
  const { x, y } = await centerOf(spot(page, name))
  await page.mouse.click(x, y)
}

test('o atalho para o conteúdo aparece por cima do cabeçalho', async ({ page }) => {
  await page.goto('/')
  await toScene(page, 'plano', 0.5)
  const skip = page.getByRole('link', { name: 'Ir para o conteúdo' })
  await skip.focus()
  const { x, y } = await centerOf(skip)
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).textContent, [x, y])).toBe('Ir para o conteúdo')
})

test('quem chega sem conta vê a página pública e vai para o cadastro', async ({ page }) => {
  const errors = collectPageErrors(page)
  await page.goto('/')
  await expect(page).toHaveTitle('HOF PRO | Prontuário para harmonização facial')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('O prontuário da harmonização começa no rosto.')
  await expect(page.locator('#preco')).toContainText('R$ 39,90')
  await expect(page.locator('#preco')).toContainText('R$ 399,99')

  // O "Criar conta" do cabeçalho só existe depois da abertura, que já tem o seu.
  const top = page.getByRole('banner').getByRole('link', { name: 'Criar conta' })
  await expect(top).toBeHidden()
  await toScene(page, 'plano', 0.5)
  await expect(top).toBeVisible()
  await expect(page.locator('[data-scene="inicio"]').getByRole('link')).toBeHidden()
  await top.click()
  await expect(page).toHaveURL(/\/cadastro$/)
  expect(errors).toEqual([])
})

test('o ponto marcado no rosto muda o estoque, o orçamento e o retorno', async ({ page }) => {
  await page.goto('/')
  await expect(region(page, 'O orçamento sai preenchido do plano.')).toContainText('R$ 1.650,00')
  await page.getByRole('button', { name: 'Skinbooster' }).click()

  // Pelo toque no rosto.
  await tap(page, 'Mento, pogônio')
  await expect(region(page, 'Toque no rosto e o ponto está marcado.')).toContainText('Mento, pogônio')
  await expect(region(page, 'O lote certo baixa do estoque.')).toContainText('SK-3350')
  await expect(region(page, 'O orçamento sai preenchido do plano.')).toContainText('R$ 2.350,00')

  // Pelo teclado, o mesmo ponto sai.
  await spot(page, 'Mento, pogônio, Skinbooster').press('Enter')
  await expect(page.getByText('Mento, pogônio: ponto retirado')).toBeVisible()
  await expect(region(page, 'O lote certo baixa do estoque.')).not.toContainText('SK-3350')
})

test('sem nenhum ponto, cada etapa diz o que fazer', async ({ page }) => {
  await page.goto('/')
  await clear(page)
  await expect(page.getByText('Marque um ponto no rosto para ver esta etapa.')).toHaveCount(5)
  await expect(page.getByRole('heading', { name: 'Marque um ponto no rosto e a ficha se monta aqui.' })).toHaveCount(1)
  await expect(page.locator('body')).not.toContainText('0 pontos')
})

test('sem nenhum ponto, o rosto responde ao toque em qualquer cena', async ({ page }) => {
  await page.goto('/')
  await clear(page)
  const stock = region(page, 'O lote certo baixa do estoque.')
  const chin = spot(page, 'Mento, pogônio')
  await toScene(page, 'estoque', 0.6)
  await expect(chin.locator('i')).toHaveCSS('opacity', '1')
  await tap(page, 'Mento, pogônio')
  await expect(stock).toContainText('AH-0417')
  await expect(stock).not.toContainText('Marque um ponto')

  // Os lugares seguem abertos até a cena mudar: quem marcou pelo teclado não perde o foco.
  await chin.press('Enter')
  await expect(stock).toContainText('Marque um ponto')
  await chin.press('Enter')
  await expect(stock).toContainText('AH-0417')
  await expect(chin).toBeFocused()
  await toScene(page, 'termo', 0.6)
  await expect(page.locator('.lp-spots')).toHaveAttribute('inert')
  await toScene(page, 'estoque', 0.6)
  await expect(page.locator('.lp-spots')).toHaveAttribute('inert')
})

test('o ponto segue o rosto', async ({ page }) => {
  await page.goto('/')
  const before = await centerOf(spot(page, 'Mento, pogônio'))
  await toScene(page, 'plano', 0.5)
  const after = await centerOf(spot(page, 'Mento, pogônio'))
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(100)

  await tap(page, 'Mento, pogônio')
  const row = region(page, 'Toque no rosto e o ponto está marcado.').getByRole('listitem').filter({ hasText: 'Mento, pogônio' })
  await expect(row).toBeVisible()
  await expect(row).toHaveCSS('opacity', '1') // quem marcou agora não espera a malha passar

  // Fora do início e do plano, os pontos só mostram: sem bandeja, um toque não diria o que faz.
  await toScene(page, 'estoque', 0.6)
  await expect(page.locator('.lp-tray')).toBeHidden()
  await expect(page.locator('.lp-spots')).toHaveAttribute('inert')
})

test('recarregar no meio abre a cena certa', async ({ page }) => {
  await page.addInitScript(() => {
    window.seen = []
    const look = () => {
      const stage = document.querySelector('.lp-stage[data-pose]')
      const on = [...document.querySelectorAll('[data-scene]')].filter((el) => getComputedStyle(el).opacity > 0).map((el) => el.dataset.scene)
      const now = stage && `${on} ${stage.style.getPropertyValue('--intro')}`
      if (stage && window.seen.at(-1) !== now) window.seen.push(now)
      requestAnimationFrame(look)
    }
    look()
  })
  await page.goto('/')
  await toScene(page, 'orcamento', 0.6)
  const pose = await poseOf(page)
  await page.reload()
  await expect(page.locator('[data-scene="orcamento"]')).toHaveCSS('opacity', '1', { timeout: 1000 })
  const now = await poseOf(page)
  for (const key of ['x', 'y', 'size']) expect(now[key]).toBeCloseTo(pose[key], 2)
  await expect(page.locator('.lp-spots')).toHaveAttribute('inert')
  for (const { id } of SCENES) if (id !== 'orcamento') await expect(page.locator(`[data-scene="${id}"]`)).toHaveCSS('opacity', '0')
  // Quadro a quadro, desde o primeiro: nem a chegada da luz nem outra cena.
  expect(await page.evaluate(() => window.seen)).toEqual(['orcamento 1.000'])
})

test('sem WebGL a foto aparece e responde ao toque', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await page.goto('/')
  const photo = page.getByRole('img', { name: 'Retrato de uma mulher, de frente' })
  await expect(photo).toHaveCSS('opacity', '1')
  await expect(page.locator('.lp-stage canvas')).toBeHidden()
  // A foto está no enquadramento da câmera, com o rosto quase da altura da tela.
  const box = await photo.boundingBox()
  const { left, top, width, height } = boxOf(await poseOf(page), page.viewportSize())
  for (const [is, want] of [[box.x, left], [box.y, top], [box.width, width], [box.height, height]]) expect(Math.abs(is - want)).toBeLessThan(2)
  expect(height).toBeGreaterThan(700)
  await tap(page, 'Mento, pogônio')
  await expect(spot(page, 'Mento, pogônio, Botox')).toHaveAttribute('aria-pressed', 'true')
})

test('mudar o tamanho da janela mantém os pontos no rosto', async ({ page }) => {
  const chin = SPOTS.find((s) => s.name === 'Mento, pogônio')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await toScene(page, 'plano', 0.6)
  for (const size of [{ width: 1440, height: 900 }, { width: 820, height: 1180 }]) {
    await page.setViewportSize(size)
    await expect(async () => {
      const at = project(chin.x, chin.y, await poseOf(page), size)
      const button = await centerOf(spot(page, 'Mento, pogônio'))
      expect(Math.hypot(button.x - at.x, button.y - at.y)).toBeLessThan(3)
      expect(at.x > 0 && at.x < size.width && at.y > 0 && at.y < size.height).toBe(true)
    }).toPass({ timeout: 3000 })
  }
})

test('girar a tela no meio da história não muda de cena', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await toScene(page, 'termo', 0.6)
  const progress = () => page.locator('[data-scene="termo"]').evaluate((el) => Number(el.style.getPropertyValue('--t')))
  for (const size of [{ width: 844, height: 390 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(size)
    await page.waitForTimeout(400)
    expect(await progress()).toBeCloseTo(0.6, 1)
  }
})

test('com 4 ou 16 pontos, o plano cabe entre o cabeçalho e a bandeja', async ({ page }) => {
  await page.goto('/')
  for (const many of [false, true]) {
    if (many) {
      await toScene(page, 'inicio', 0)
      for (const { name } of SPOTS) if ((await spot(page, name).getAttribute('aria-pressed')) === 'false') await spot(page, name).press('Enter')
    }
    for (const [width, height] of [[1440, 900], [1024, 768], [901, 620], [820, 1180], [768, 1024], [932, 430], [844, 390], [390, 664], [320, 568]]) {
      await page.setViewportSize({ width, height })
      await toScene(page, 'plano', 0.82)
      const room = await page.evaluate(() => {
        const edges = (selector) => [...document.querySelectorAll(selector)].filter((el) => el.checkVisibility()).map((el) => el.getBoundingClientRect())
        const head = document.querySelector('.lp-top')
        const panel = head.offsetHeight - parseFloat(getComputedStyle(head, '::before').bottom)
        const text = edges('.lp-plan h2, .lp-plan p, .lp-plan li')
        const tray = document.querySelector('.lp-options')
        return {
          above: Math.min(...text.map((r) => r.top)) - panel,
          below: Math.min(...edges('.lp-tray p, .lp-options').filter((r) => r.height > 2).map((r) => r.top)) - Math.max(...text.map((r) => r.bottom)),
          spots: Math.min(...edges('.lp-spots button').map((r) => r.top + 22)) - panel,
          cut: tray.scrollWidth - tray.clientWidth,
        }
      })
      const where = `${width}x${height} com ${many ? 16 : 4} pontos`
      expect(room.above, `título em ${where}`).toBeGreaterThanOrEqual(0)
      expect(room.below, `bandeja em ${where}`).toBeGreaterThanOrEqual(0)
      expect(room.spots, `pontos em ${where}`).toBeGreaterThanOrEqual(10)
      expect(room.cut, `tratamentos em ${where}`).toBe(0)
    }
  }
})

test.describe('com movimento reduzido', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })
  test('cada cena aparece pronta', async ({ page }) => {
    await page.goto('/')
    for (const { id } of SCENES) {
      await toScene(page, id, 0.1)
      const scene = page.locator(`[data-scene="${id}"]`)
      await expect(scene).toHaveCSS('opacity', '1')
      expect(await scene.evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--t')))).toBe(1)
      const { yaw, pitch } = await poseOf(page)
      expect([yaw, pitch]).toEqual([0, 0])
      await expect(page.locator('.lp-tray')).toBeVisible({ visible: id === 'inicio' || id === 'plano' })
    }
  })
})

test.describe('no celular', () => {
  test.use(PHONE)
  test('a ação e o rosto cabem na primeira tela, sem rolar de lado', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('[data-scene="inicio"]').getByRole('link', { name: 'Criar conta' })).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.lp-options')).toBeInViewport({ ratio: 1 })
    for (const { name } of SPOTS) await expect(spot(page, name)).toBeInViewport({ ratio: 0.99 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })

  test('a lista do plano tem a linha de cada ponto que acende', async ({ page }) => {
    await page.goto('/')
    await toScene(page, 'plano', 0.82)
    const rows = region(page, 'Toque no rosto e o ponto está marcado.').getByRole('listitem')
    await expect(rows).toHaveCount(4)
    for (const row of await rows.all()) await expect(row).toHaveCSS('opacity', '1')
    await expect(rows.first()).toContainText('Testa')
  })

  test('arrastar sobre um ponto rola a página, e tocar marca', async ({ page }) => {
    await page.goto('/')
    await expect(marked(page)).toHaveCount(4)
    const { x, y } = await centerOf(spot(page, 'Mento, pogônio'))
    const finger = await page.context().newCDPSession(page)
    const touch = (type, at) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] })
    await touch('touchStart', { x, y })
    for (let i = 1; i <= 10; i++) await touch('touchMove', { x, y: y - i * 20 })
    await touch('touchEnd')
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100)
    await expect(marked(page)).toHaveCount(4)

    await toScene(page, 'inicio', 0)
    const chin = await centerOf(spot(page, 'Mento, pogônio'))
    await page.touchscreen.tap(chin.x, chin.y)
    await expect(marked(page)).toHaveCount(5)
  })
})
