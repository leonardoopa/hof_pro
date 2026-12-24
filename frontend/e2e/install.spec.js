import { expect, test } from '@playwright/test'
import { signIn } from './helpers.js'

/** Lê o manifesto pelo endereço que está no index.html. Arquivo que falta viria como a página do app, em HTML. */
async function readManifest(page) {
  await page.goto('/entrar')
  const link = page.locator('link[rel="manifest"]')
  await expect(link).toHaveAttribute('href', '/manifest.webmanifest')
  const res = await page.request.get(await link.getAttribute('href'))
  expect(res.headers()['content-type']).toContain('application/manifest+json')
  return res.json()
}

// Largura e altura ficam no começo de todo PNG (bloco IHDR).
const pngSize = (body) => `${body.readUInt32BE(16)}x${body.readUInt32BE(20)}`

/** Tamanho real do PNG. O tipo da resposta denuncia o ícone que não existe. */
async function iconSize(page, src) {
  const res = await page.request.get(src)
  expect(res.headers()['content-type'], src).toContain('image/png')
  return pngSize(await res.body())
}

const toRgb = (page, color) =>
  page.evaluate((value) => {
    const { style } = new Option()
    style.color = value
    return style.color
  }, color)

/** Cor da barra do navegador: a da primeira meta theme-color que vale para o tema do sistema. */
const barColor = async (page) =>
  toRgb(page, await page.evaluate(() => [...document.querySelectorAll('meta[name="theme-color"]')].find((m) => matchMedia(m.media).matches)?.content))

const background = (page, selector) => page.locator(selector).evaluate((el) => getComputedStyle(el).backgroundColor)

test('dá para instalar: nome, tela inicial e ícones que existem no tamanho declarado', async ({ page }) => {
  const manifest = await readManifest(page)
  expect(manifest).toMatchObject({ name: 'HOF PRO', short_name: 'HOF PRO', lang: 'pt-BR', id: '/hoje', start_url: '/hoje', scope: '/', display: 'standalone' })
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', manifest.description)

  const png = manifest.icons.filter((icon) => icon.type === 'image/png')
  expect(png.map((icon) => `${icon.sizes} ${icon.purpose ?? 'any'}`).sort()).toEqual(['192x192 any', '512x512 any', '512x512 maskable'])
  for (const icon of png) expect(await iconSize(page, icon.src), icon.src).toBe(icon.sizes)
  const svg = manifest.icons.find((icon) => icon.type === 'image/svg+xml')
  expect(svg.sizes).toBe('any')
  expect((await page.request.get(svg.src)).headers()['content-type']).toContain('image/svg+xml')

  // O iPhone não usa os ícones do manifesto.
  const apple = page.locator('link[rel="apple-touch-icon"]')
  await expect(apple).toHaveAttribute('href', /\.png$/)
  expect(await iconSize(page, await apple.getAttribute('href'))).toBe('180x180')

  // O próprio navegador lê o manifesto, sem erro.
  const browser = await page.context().newCDPSession(page)
  const parsed = await browser.send('Page.getAppManifest')
  expect(parsed.url).toMatch(/\/manifest\.webmanifest$/)
  expect(parsed.errors).toEqual([])
})

test('os atalhos do ícone abrem Hoje, Agenda e Pacientes', async ({ page }) => {
  const { shortcuts } = await readManifest(page)
  expect(shortcuts.map((item) => item.name)).toEqual(['Hoje', 'Agenda', 'Pacientes'])
  await signIn(page)
  for (const { name, url } of shortcuts) {
    await page.goto(url)
    await expect(page).toHaveTitle(`${name} | HOF PRO`)
  }
})

test.describe('cor da barra do navegador', () => {
  test.use({ colorScheme: 'light' })

  test('é a da moldura, e o manifesto usa as mesmas cores da tela', async ({ page }) => {
    const manifest = await readManifest(page)
    await signIn(page)
    await page.goto('/hoje')
    const frame = await background(page, '.shell')
    expect(await barColor(page)).toBe(frame)
    expect(await toRgb(page, manifest.theme_color)).toBe(frame)
    expect(await toRgb(page, manifest.background_color)).toBe(await background(page, '.main'))

    // Sem tema escolhido no app, vale o do sistema.
    await page.emulateMedia({ colorScheme: 'dark' })
    const dark = await background(page, '.shell')
    expect(dark).not.toBe(frame)
    expect(await barColor(page)).toBe(dark)
  })

  test('acompanha o tema escolhido no app, também ao abrir de novo', async ({ page }) => {
    await signIn(page)
    await page.goto('/hoje')
    const light = await background(page, '.shell')
    await page.getByRole('button', { name: 'Usar tema escuro' }).click()
    const dark = await background(page, '.shell')
    expect(dark).not.toBe(light)
    expect(await barColor(page)).toBe(dark)

    await page.reload()
    await expect(page.getByRole('button', { name: 'Usar tema claro' })).toBeVisible()
    expect(await barColor(page)).toBe(dark)

    await page.getByRole('button', { name: 'Usar tema claro' }).click()
    expect(await barColor(page)).toBe(light)
    // A escolha vale mais que o tema do sistema.
    await page.emulateMedia({ colorScheme: 'dark' })
    expect(await background(page, '.shell')).toBe(light)
    expect(await barColor(page)).toBe(light)
  })
})
