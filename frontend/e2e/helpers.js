// Preparação dos testes pela API, para cada teste começar direto na tela que ele exercita.
import { appendFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { SCENES, TOTAL } from '../src/landing/stage/storyline.js'

let counter = 0
const unique = () => `${Date.now()}-${++counter}`

/** Um convite ainda não usado. A conta dos gastos fica em arquivo porque um teste que falha troca o processo. */
export function invite() {
  const spent = join(process.env.E2E_DATA_DIR, 'convites-usados')
  appendFileSync(spent, '.')
  return `e2e-${statSync(spent).size}`
}

/** Cria um profissional novo e deixa o navegador autenticado. Devolve um cliente da API com o mesmo token. */
export async function signIn(page) {
  const email = `e2e-${unique()}@example.com`
  const password = 'senha-de-teste-123'
  const res = await page.request.post('/api/auth/register', { data: { full_name: 'Profissional E2E', email, password, invite: invite() } })
  expect(res.ok(), await res.text()).toBeTruthy()
  const { access_token: token } = await res.json()
  await page.addInitScript((value) => localStorage.setItem('hofpro.token', value), token)

  const headers = { Authorization: `Bearer ${token}` }
  const call = async (method, path, options = {}) => {
    const response = await page.request[method](`/api${path}`, { headers, ...options })
    expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBeTruthy()
    return response.status() === 204 ? null : response.json()
  }
  return {
    email,
    password,
    get: (path) => call('get', path),
    post: (path, data) => call('post', path, { data }),
    put: (path, data) => call('put', path, { data }),
    patch: (path, data) => call('patch', path, { data }),
    upload: (path, file, kind = 'frontal') => call('post', path, { multipart: { file, kind } }),
  }
}

/** Paciente com a anamnese ainda em branco. */
export const createPatient = (api, full_name = 'Paciente E2E') => api.post('/patients', { full_name })

/** Sem o runtime e o modelo do MediaPipe, a tela cai no modelo padrão de pontos: caminho determinístico e sem rede. */
export const blockFaceDetection = (page) =>
  page.route(/cdn\.jsdelivr\.net\/npm\/@mediapipe|storage\.googleapis\.com\/mediapipe-models/, (route) => route.abort())

/** Segura os pedidos deste método a `url` até release(): o que a pessoa faz enquanto espera. held() diz se já há um esperando. */
export async function holdRequests(page, method, url) {
  let release
  let waiting = false
  const released = new Promise((done) => (release = done))
  await page.route(url, async (route) => {
    if (route.request().method() !== method) return route.fallback()
    waiting = true
    await released
    await route.continue()
  })
  return { held: () => waiting, release }
}

/** Coleta erros de console e exceções da página. Use com expect(errors).toEqual([]) no fim do teste. */
export function collectPageErrors(page) {
  const errors = []
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
  page.on('console', (msg) => {
    // O runtime do MediaPipe escreve os próprios logs de nível INFO no console.error.
    if (msg.type() === 'error' && !msg.text().startsWith('INFO: ')) errors.push(`console: ${msg.text()}`)
  })
  return errors
}

/** Imagem sem rosto, gerada no navegador: gradiente e manchas, para a simulação ter textura onde agir. */
export async function syntheticPhoto(page, { width = 800, height = 1000 } = {}) {
  const dataUrl = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      const gradient = ctx.createLinearGradient(0, 0, w, h)
      gradient.addColorStop(0, '#e8c9b0')
      gradient.addColorStop(1, '#b98a6f')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = `rgba(${(i * 37) % 255}, ${(i * 17) % 255}, ${(i * 91) % 255}, 0.18)`
        ctx.beginPath()
        ctx.arc((i * 131) % w, (i * 197) % h, 6 + (i % 14), 0, Math.PI * 2)
        ctx.fill()
      }
      return canvas.toDataURL('image/jpeg', 0.92)
    },
    [width, height],
  )
  return { name: 'sintetica.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(dataUrl.split(',')[1], 'base64') }
}

/** Anamnese salva com "não" em tudo, menos nas chaves de `yes` ({ alergias: 'Dipirona' }). */
export async function saveAnamnesis(api, patient, yes = {}) {
  const questions = (await api.get('/anamnesis/questions')).filter((q) => q.section === 'saude')
  const answers = questions.map((q) => ({ question_id: q.id, answer: q.key in yes, detail: yes[q.key] ?? '' }))
  return api.put(`/patients/${patient.id}/anamnesis`, { answers, notes: '' })
}

/** Plano com um ponto por par [região, tratamento]. */
export const createPlan = (api, patient, ...pairs) =>
  api.post(`/patients/${patient.id}/plans`, {
    points: pairs.map(([region, treatment], i) => ({ region, treatment, x: 0.4 + i * 0.05, y: 0.36, amount: 2 })),
  })

/** Para o relógio do navegador às 10h e devolve at('14:00', dias) no dia do servidor. Pede timezoneId 'America/Sao_Paulo'. */
export async function stopClock(page, api) {
  const { date } = await api.get('/today')
  const at = (time, days = 0) => new Date(+new Date(`${date}T${time}:00-03:00`) + days * 86_400_000)
  await page.clock.setFixedTime(at('10:00'))
  return at
}

/** Agendamento de meia hora a partir de `starts`. */
export const book = (api, starts, body) =>
  api.post('/appointments', { starts_at: starts.toISOString(), ends_at: new Date(+starts + 1_800_000).toISOString(), ...body })

/** Assinatura do paciente num termo, pela API. O termo de um procedimento só existe depois que ele entra num plano. */
export async function signTerm(page, api, patient, kind) {
  const terms = await api.get(`/patients/${patient.id}/consents/terms`)
  const signature = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 300, height: 120 })
    canvas.getContext('2d').fillRect(20, 50, 200, 6)
    return canvas.toDataURL('image/png')
  })
  const term_id = terms.find((t) => t.kind === kind).id
  return api.post(`/patients/${patient.id}/consents`, { term_id, signer_name: patient.full_name, signature })
}

/** A tela que sobra num iPhone com as barras do navegador à vista. */
export const PHONE = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }

/** A ação principal no polegar: inteira à vista, logo acima da barra de baixo e com altura de toque. */
export async function expectAtThumb(page, button) {
  await expect(button).toBeInViewport({ ratio: 1 })
  const box = await button.boundingBox()
  const bar = await page.getByRole('navigation', { name: 'Principal' }).boundingBox()
  expect(box.y + box.height, 'acima da barra').toBeLessThanOrEqual(bar.y)
  expect(box.y, 'perto da barra').toBeGreaterThan(bar.y - 100)
  expect(box.height, 'altura de toque').toBeGreaterThanOrEqual(44)
}

/** Rola a história da página pública até o instante `t` (0 a 1) da cena `id` e espera a câmera chegar. */
export async function toScene(page, id, t) {
  const index = SCENES.findIndex((s) => s.id === id)
  const run = SCENES.slice(0, index).reduce((sum, s) => sum + s.length, 0) + t * SCENES[index].length
  const goal = await page.locator('.lp-story').evaluate(async (story, part) => {
    // Se a janela acabou de mudar de tamanho, a página ainda vai devolver a rolagem ao mesmo instante.
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
    window.scrollTo(0, story.offsetTop + part * (story.offsetHeight - innerHeight))
    return matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : null
  }, run / TOTAL)
  await expect
    .poll(() => page.locator(`[data-scene="${id}"]`).evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--t'))))
    .toBeCloseTo(goal ?? t, 2)
}
