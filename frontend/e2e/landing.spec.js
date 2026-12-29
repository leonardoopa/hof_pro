import { expect, test } from '@playwright/test'
import { SPOTS } from '../src/landing/journey.js'
import { FACE, boxOf, project } from '../src/landing/portrait/geometry.js'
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

const TITLES = { dia: 'De manhã, o dia inteiro está numa tela só.', seguranca: 'O que protege você e o paciente.', preco: 'Um plano, com tudo dentro.', duvidas: 'Antes de assinar' }
/** O título da seção está inteiro na tela, abaixo do painel do cabeçalho. */
async function expectTitle(page, id) {
  const title = page.locator(`#${id}`).getByRole('heading', { name: TITLES[id] })
  await expect(title).toBeInViewport({ ratio: 1 })
  await expect(title).toHaveCSS('opacity', '1')
  const room = await title.evaluate((el) => {
    const head = document.querySelector('.lp-top')
    return el.getBoundingClientRect().top - (head.offsetHeight - parseFloat(getComputedStyle(head, '::before').bottom))
  })
  expect(room, id).toBeGreaterThan(8)
}

/** Quanto o desenho em volta de um botão está fora do lugar dele na foto, em px da foto. */
async function driftOf(page, name) {
  const { x, y } = SPOTS.find((s) => s.name === name)
  const view = {
    shot: (await page.screenshot()).toString('base64'),
    place: { x: x * FACE.width, y: y * FACE.height },
    at: await centerOf(spot(page, name)),
    zoom: ((await poseOf(page)).size * page.viewportSize().height) / FACE.height,
  }
  return page.evaluate(async ({ shot, place, at, zoom }) => {
    const [HALF, REACH] = [36, 14] // o recorte comparado e até onde ele é procurado
    const load = async (src) => createImageBitmap(await (await fetch(src)).blob())
    const greyOf = (image, { x, y }, half, zoom) => {
      const side = half * 2 + 1
      const pen = Object.assign(document.createElement('canvas'), { width: side, height: side }).getContext('2d')
      pen.drawImage(image, x - (side / 2) * zoom, y - (side / 2) * zoom, side * zoom, side * zoom, 0, 0, side, side)
      const { data } = pen.getImageData(0, 0, side, side)
      return Array.from({ length: side * side }, (_, i) => 0.3 * data[i * 4] + 0.6 * data[i * 4 + 1] + 0.1 * data[i * 4 + 2])
    }
    const centred = (list) => {
      const mean = list.reduce((a, b) => a + b) / list.length
      const size = Math.hypot(...list.map((v) => v - mean))
      return list.map((v) => (v - mean) / size)
    }
    const photo = centred(greyOf(await load('/reference-face.webp'), place, HALF, 1))
    const drawn = greyOf(await load(`data:image/png;base64,${shot}`), at, HALF + REACH, zoom)
    const [small, large] = [HALF * 2 + 1, (HALF + REACH) * 2 + 1]
    let best = { like: -1 }
    for (let dy = 0; dy <= REACH * 2; dy++) {
      for (let dx = 0; dx <= REACH * 2; dx++) {
        const part = centred(photo.map((_, i) => drawn[(Math.floor(i / small) + dy) * large + (i % small) + dx]))
        const like = part.reduce((sum, v, i) => sum + v * photo[i], 0)
        if (like > best.like) best = { like, off: Math.hypot(dx - REACH, dy - REACH) }
      }
    }
    return best
  }, view)
}

test('o atalho para o conteúdo aparece por cima do cabeçalho', async ({ page }) => {
  await page.goto('/')
  await toScene(page, 'plano', 0.5)
  const skip = page.getByRole('link', { name: 'Ir para o conteúdo' })
  await skip.focus()
  const { x, y } = await centerOf(skip)
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).textContent, [x, y])).toBe('Ir para o conteúdo')
})

/** O que a conversa do WhatsApp traz escrito. */
async function request(link) {
  await expect(link).toHaveAttribute('target', '_blank')
  const url = new URL(await link.getAttribute('href'))
  expect(url.host).toBe('wa.me')
  return url.searchParams.get('text').replace(/\s/g, ' ')
}

test('quem chega sem conta vê a página pública e assina pelo WhatsApp', async ({ page }) => {
  const errors = collectPageErrors(page)
  await page.goto('/')
  await expect(page).toHaveTitle('HOF PRO | Prontuário para harmonização facial')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('O prontuário da harmonização começa no rosto.')
  await expect(page.locator('#preco')).toContainText('R$ 39,90')
  await expect(page.locator('#preco')).toContainText('R$ 399,99')

  // O "Assinar" do cabeçalho só existe depois da abertura, que já tem o seu.
  const top = page.getByRole('banner').getByRole('link', { name: 'Assinar' })
  await expect(top).toBeHidden()
  await toScene(page, 'plano', 0.5)
  await expect(top).toBeVisible()
  await expect(page.locator('[data-scene="inicio"]').getByRole('link')).toBeHidden()
  expect(await request(top)).toBe('Olá! Quero assinar o HOF PRO.')
  const price = page.locator('#preco')
  expect(await request(price.getByRole('link', { name: 'Assinar por mês' }))).toBe('Olá! Quero assinar o HOF PRO no plano mensal, R$ 39,90 por mês.')
  expect(await request(price.getByRole('link', { name: 'Assinar por ano' }))).toBe('Olá! Quero assinar o HOF PRO no plano anual, R$ 399,99 por ano.')
  await expect(page.locator('a[href*="cadastro"]')).toHaveCount(0)
  await expect(page.getByText('Criar conta')).toHaveCount(0)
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
  await expect(page.locator('[data-scene="orcamento"]')).toHaveCSS('opacity', '1')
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

// A projeção existe duas vezes: no shader, que desenha o rosto, e em `project()`, que põe os botões.
test('com o rosto virado, o botão cai no lugar certo do rosto desenhado', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  for (const [id, turn] of [['plano', -1], ['estoque', 1]]) {
    await toScene(page, id, 0.88)
    expect((await poseOf(page)).yaw * turn).toBeGreaterThan(0.2)
    await expect(page.locator('.lp-stage canvas')).toBeVisible()
    await page.addStyleTag({ content: '.lp-scene, .lp-spots, .lp-tray, .lp-top, .lp-face svg { opacity: 0 !important }' })
    // Os lugares com traço nítido em volta: as sobrancelhas e os lábios. Nos outros a pele é lisa.
    for (const name of ['Testa, medial direita', 'Testa, medial esquerda', 'Vermelhão superior', 'Vermelhão inferior']) {
      const { like, off } = await driftOf(page, name)
      expect(like, `${name} em ${id}`).toBeGreaterThan(0.85)
      expect(off, `${name} em ${id}`).toBeLessThan(4)
    }
  }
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

// Sem a ancoragem de rolagem do Chromium, que o Safari não tem.
for (const [from, to] of [[{ width: 390, height: 664 }, { width: 750, height: 340 }], [{ width: 820, height: 1180 }, { width: 1180, height: 820 }]]) {
  test(`depois da história, girar de ${from.width}×${from.height} e voltar fica na mesma seção`, async ({ page }) => {
    await page.setViewportSize(from)
    await page.goto('/')
    await page.addStyleTag({ content: '* { overflow-anchor: none !important }' })
    for (const id of ['seguranca', 'preco', 'duvidas']) {
      await page.evaluate((hash) => (window.location.hash = hash), id)
      await expectTitle(page, id)
      for (const size of [to, from]) {
        await page.setViewportSize(size)
        await page.waitForTimeout(300)
        await expectTitle(page, id)
      }
    }
    // E no meio de uma seção, na linha que estava no alto.
    const fact = page.getByText('Antes e depois dentro da regra')
    await fact.evaluate(async (el) => {
      window.scrollBy(0, el.getBoundingClientRect().top - 110)
      // A página anota o lugar no evento de rolagem, no quadro seguinte. Ninguém gira o aparelho antes disso.
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
    })
    expect((await fact.boundingBox()).y).toBeCloseTo(110, 0)
    for (const size of [to, from]) {
      await page.setViewportSize(size)
      await page.waitForTimeout(300)
      await expect(fact).toBeInViewport({ ratio: 1 })
    }
  })
}

for (const [way, go] of [
  ['pelo menu', async (page) => {
    await page.goto('/')
    await page.getByRole('navigation', { name: 'Página' }).getByRole('link', { name: 'Preço' }).click()
  }],
  ['pelo endereço', (page) => page.goto('/#preco')],
]) {
  test(`quem chega ao preço ${way} volta pelo teclado sem perder o foco nem o lugar`, async ({ page }) => {
    await go(page)
    await expectTitle(page, 'preco')
    await page.locator('#preco').getByRole('link', { name: 'Assinar por mês' }).focus()
    const before = await page.evaluate(() => window.scrollY)
    await page.keyboard.press('Shift+Tab')
    await page.waitForTimeout(300)
    await expect(page.locator(':focus')).toBeInViewport({ ratio: 1 })
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(5)
    await expect(page.locator('.lp-spots')).toHaveAttribute('inert')
  })
}

test('o menu leva a cada seção, com o título inteiro abaixo do cabeçalho', async ({ page }) => {
  await page.goto('/')
  const menu = page.getByRole('navigation', { name: 'Página' })
  for (const [width, height] of [[1440, 900], [1024, 768], [901, 620]]) {
    await page.setViewportSize({ width, height })
    for (const [name, id] of [['O dia', 'dia'], ['Preço', 'preco'], ['Segurança', 'seguranca'], ['Dúvidas', 'duvidas']]) {
      await menu.getByRole('link', { name }).click()
      await expect(page).toHaveURL(new RegExp(`#${id}$`))
      await expectTitle(page, id)
    }
  }
})

test('o ponto marcado na abertura aparece na ficha e no fecho', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Skinbooster' }).click()
  await tap(page, 'Mento, pogônio')
  await toScene(page, 'ficha', 1)
  const record = region(page, 'Tudo isso saiu de 5 pontos no rosto.')
  await expect(record).toHaveCSS('opacity', '1')
  await expect(record).toContainText('SK-3350')

  const end = region(page, 'Comece pelo próximo paciente.')
  await end.evaluate((el) => window.scrollTo(0, el.offsetTop + el.offsetHeight - innerHeight))
  const dots = end.locator('.lp-finale-dots i')
  await expect(dots).toHaveCount(5)
  for (const dot of await dots.all()) await expect(dot).toHaveCSS('opacity', '1')
  // O queixo fica no eixo, abaixo dos outros quatro pontos e acima do botão.
  const [chin, ...others] = (await Promise.all((await dots.all()).map(centerOf))).sort((a, b) => b.y - a.y)
  expect(Math.abs(chin.x - 640)).toBeLessThan(6)
  expect(chin.y - others[0].y).toBeGreaterThan(40)
  expect(chin.y).toBeLessThan((await end.getByRole('link', { name: 'Assinar' }).boundingBox()).y)
  await expect(end.locator('canvas')).toBeVisible()
})

for (const [width, height] of [[320, 568], [390, 664], [820, 1180], [1024, 768], [1440, 900]]) {
  test(`em ${width}×${height}, a página inteira passa sem erro nem rolagem lateral`, async ({ page }) => {
    const errors = collectPageErrors(page)
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.locator('.lp-stage[data-pose]')).toBeVisible()
    const wide = await page.evaluate(async () => {
      const over = []
      for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.6) {
        window.scrollTo(0, y)
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
        if (document.documentElement.scrollWidth > innerWidth) over.push(y)
      }
      return over
    })
    expect(wide).toEqual([])
    // Nas telas menores o menu não aparece, e a âncora vem pelo endereço.
    for (const id of Object.keys(TITLES)) {
      await page.evaluate((hash) => (window.location.hash = hash), id)
      await expectTitle(page, id)
    }
    expect(errors).toEqual([])
  })
}

test('recarregar numa âncora ou no meio de uma seção volta ao mesmo lugar', async ({ page }) => {
  await page.goto('/#preco')
  await expectTitle(page, 'preco')
  await page.reload()
  await expectTitle(page, 'preco')

  const fact = page.getByText('Foto só com o seu acesso')
  await fact.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 300))
  await expect.poll(async () => (await fact.boundingBox()).y).toBeCloseTo(300, 0)
  await page.reload()
  await expect(fact).toBeInViewport({ ratio: 1 })
  await expect.poll(async () => Math.abs((await fact.boundingBox()).y - 300)).toBeLessThan(4)

  // No palco preso, também o instante: a segunda frase do dia.
  const beat = page.getByText('A alergia aparece antes de a pessoa sentar.')
  await page.locator('#dia').evaluate((el) => window.scrollTo(0, el.offsetTop + 0.48 * (el.offsetHeight - innerHeight)))
  await expect(beat).toHaveCSS('opacity', '1')
  await page.reload()
  await expect(beat).toHaveCSS('opacity', '1')
})

test('voltar da entrada devolve o lugar e os pontos, mesmo com âncora no endereço', async ({ page }) => {
  await page.goto('/#preco')
  await expectTitle(page, 'preco')
  await toScene(page, 'inicio', 0)
  await page.getByRole('button', { name: 'Skinbooster' }).click()
  await tap(page, 'Mento, pogônio')
  await expect(marked(page)).toHaveCount(5)
  await toScene(page, 'orcamento', 0.6)
  const place = await page.evaluate(() => window.scrollY)
  const same = async () => {
    await expect(page.locator('[data-scene="orcamento"]')).toHaveCSS('opacity', '1')
    await expect(marked(page)).toHaveCount(5)
    await expect(page.locator('[data-scene="orcamento"]')).toContainText('R$ 2.350,00')
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - place)).toBeLessThan(4)
  }
  await page.getByRole('banner').getByRole('link', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
  await page.goBack()
  await same()
  await page.reload()
  await same()

  // Quem abre o endereço de novo começa do começo, com o plano de exemplo.
  await page.goto('about:blank')
  await page.goto('/')
  await expect(marked(page)).toHaveCount(4)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('o que ficou guardado e não serve mais não atrapalha a volta', async ({ page }) => {
  const errors = collectPageErrors(page)
  await page.goto('/')
  for (const old of ['5000', '{"y":', '{"y":"x","marks":[{"id":"nariz","treatment":"botox"}]}', 'null']) {
    // Escrito depois do `pagehide` da página, que guarda o que é de hoje.
    await page.addInitScript((value) => sessionStorage.setItem('hofpro.landing', value), old)
    await page.reload()
    await expect(marked(page)).toHaveCount(4)
  }
  expect(errors).toEqual([])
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

test('no plano, cada linha diz o tratamento por escrito', async ({ page }) => {
  await page.goto('/')
  for (const [width, height, seen] of [[844, 390, true], [390, 664, true], [320, 568, false]]) {
    await page.setViewportSize({ width, height })
    await toScene(page, 'plano', 0.82)
    const names = page.locator('.lp-plan li span + span')
    await expect(names).toHaveText(['Botox', 'Botox', 'Preenchimento', 'Preenchimento'])
    for (const name of await names.all()) {
      await expect(name).toBeVisible() // no celular pequeno ele sai só da vista: o leitor de tela continua lendo
      const { clip, cut } = await name.evaluate((el) => ({ clip: getComputedStyle(el).clipPath, cut: el.scrollWidth > el.clientWidth + 1 || el.getClientRects().length > 1 }))
      expect(clip === 'none', `${width}x${height}`).toBe(seen)
      if (seen) expect(cut, `${width}x${height}`).toBe(false)
    }
  }
})

test.describe('com movimento reduzido', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })
  test('a âncora do dia deixa o título abaixo do cabeçalho', async ({ page }) => {
    await page.goto('/')
    for (const [width, height] of [[390, 664], [910, 700], [1024, 768], [1440, 900]]) {
      await page.setViewportSize({ width, height })
      await page.evaluate(() => (window.location.hash = ''))
      await page.evaluate(() => (window.location.hash = 'dia'))
      await expectTitle(page, 'dia')
    }
  })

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

  test('girar a tela também não muda de cena', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await toScene(page, 'ficha', 0.85)
    const progress = () => page.locator('.lp-story').evaluate((el) => window.scrollY / (el.offsetHeight - innerHeight))
    const before = await progress()
    for (const size of [{ width: 820, height: 1180 }, { width: 390, height: 664 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(size)
      await expect.poll(progress).toBeCloseTo(before, 2)
      await expect(page.locator('[data-scene="ficha"]')).toHaveCSS('opacity', '1')
    }
  })
})

test.describe('no celular', () => {
  test.use(PHONE)
  test('o "Entrar" do rodapé abre a entrada do alto', async ({ page }) => {
    await page.goto('/#preco')
    await page.getByRole('contentinfo').getByRole('link', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/entrar$/)
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })

  test('a ação e o rosto cabem na primeira tela, sem rolar de lado', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('[data-scene="inicio"]').getByRole('link', { name: 'Assinar' })).toBeInViewport({ ratio: 1 })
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
