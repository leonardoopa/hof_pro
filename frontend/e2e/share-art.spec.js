// Evolução: comparar as fotos na própria imagem e montar a arte de antes e depois, que só sai com autorização e CRO.
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { blockFaceDetection, collectPageErrors, createPatient, signIn, syntheticPhoto } from './helpers.js'

const appErrors = (errors) => errors.filter((line) => !line.includes('net::ERR_FAILED'))
const CRO = { full_name: 'Ana Prado', professional_title: 'Cirurgiã-Dentista', license_number: 'CRO-SP 12345' }
const CREDIT = 'Ana Prado, Cirurgiã-Dentista, CRO-SP 12345'

/** Paciente com duas fotos de rosto: [antes, depois]. */
async function patientWithPhotos(page, api) {
  await blockFaceDetection(page)
  const patient = await createPatient(api, 'Paciente da Arte')
  const path = `/patients/${patient.id}/photos`
  const before = await api.upload(path, await syntheticPhoto(page))
  const after = await api.upload(path, await syntheticPhoto(page, { width: 900, height: 1200 }))
  return { patient, before, after, url: `/pacientes/${patient.id}/evolucao` }
}

async function authorizeImage(page, api, patient) {
  const terms = await api.get(`/patients/${patient.id}/consents/terms`)
  const signature = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.getContext('2d').fillRect(10, 10, 200, 4)
    return canvas.toDataURL('image/png')
  })
  const term_id = terms.find((t) => t.kind === 'uso_imagem').id
  return api.post(`/patients/${patient.id}/consents`, { term_id, signer_name: patient.full_name, signature })
}

/** Tamanho da imagem baixada, lido pelo próprio navegador. */
async function imageSize(page, download) {
  const data = (await readFile(await download.path())).toString('base64')
  return page.evaluate(async (b64) => {
    const img = new Image()
    img.src = `data:image/jpeg;base64,${b64}`
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  }, data)
}

const exportsLogged = async (api) => (await api.get('/audit')).filter((l) => l.resource === 'arte_antes_depois').length

test('evolução: o divisor anda na própria foto, pelo mouse e pelo teclado, e a tela diz o tempo entre as fotos', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const { before, after, url, patient } = await patientWithPhotos(page, api)
  // A API não deixa mudar a data de uma foto: aqui a primeira chega como tirada 16 dias antes.
  await page.route(`**/api/patients/${patient.id}/photos`, async (route) => {
    const response = await route.fetch()
    const photos = await response.json()
    const old = photos.find((p) => p.id === before.id)
    old.created_at = new Date(new Date(old.created_at) - 16 * 86_400_000).toISOString()
    await route.fulfill({ response, json: photos })
  })
  await page.goto(url)

  const divider = page.getByLabel('Posição do divisor entre antes e depois')
  const photo = page.getByRole('img', { name: 'Foto de antes' })
  await expect(photo).toBeVisible()
  await expect(page.getByText('16 dias', { exact: true })).toBeVisible()
  await expect(divider).toHaveValue('50')
  await divider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(divider).toHaveValue('51')
  const box = await photo.boundingBox()
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height / 2)
  await expect.poll(async () => Math.abs(Number(await divider.inputValue()) - 20)).toBeLessThanOrEqual(2)

  // Fotos trocadas: a tela avisa e desfaz com um toque.
  await page.getByLabel('Antes', { exact: true }).selectOption(String(after.id))
  await page.getByLabel('Depois', { exact: true }).selectOption(String(before.id))
  await expect(page.getByText('A foto de "Depois" é mais antiga que a de "Antes".')).toBeVisible()
  await page.getByRole('button', { name: 'Inverter' }).click()
  await expect(page.getByText('16 dias', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Antes', { exact: true })).toHaveValue(String(before.id))
  expect(appErrors(errors)).toEqual([])
})

test('arte: sem autorização e sem CRO, a tela diz o que falta e não deixa baixar', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const { url } = await patientWithPhotos(page, api)
  await page.goto(url)
  await page.getByRole('button', { name: 'Publicar' }).click()
  await expect(page).toHaveURL(/modo=publicar/)

  const list = page.getByRole('list', { name: 'Antes de publicar' })
  await expect(list).toContainText('Falta a autorização de uso de imagem')
  await expect(list).toContainText('Falta seu registro no CRO')
  await expect(page.getByRole('button', { name: 'Baixar imagem' })).toBeDisabled()
  await list.getByRole('link', { name: 'Colher assinatura' }).click()
  await expect(page).toHaveURL(/\/prontuario$/)
  await expect(page.getByText('Uso de imagem para divulgação').first()).toBeVisible()
  expect(appErrors(errors)).toEqual([])
})

test('arte: com autorização e CRO, baixa a imagem no formato escolhido, assinada e sem o nome do paciente', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const { url, patient } = await patientWithPhotos(page, api)
  await authorizeImage(page, api, patient)
  await page.goto(`${url}?modo=publicar`)

  const list = page.getByRole('list', { name: 'Antes de publicar' })
  await expect(list).toContainText('Autorização de uso de imagem assinada')
  await list.getByRole('button', { name: 'Preencher' }).click()
  const profile = page.getByRole('dialog', { name: 'Meu perfil' })
  await profile.getByLabel('Nome completo').fill(CRO.full_name)
  await profile.getByLabel('Título').fill(CRO.professional_title)
  await profile.getByLabel('Registro no CRO').fill(CRO.license_number)
  await profile.getByRole('button', { name: 'Salvar' }).click()
  await expect(list).toContainText(`Assinada por ${CREDIT}`)
  await expect(page.getByRole('img', { name: /^Prévia da arte/ })).toHaveAttribute('aria-label', new RegExp(CREDIT))

  const save = page.getByRole('button', { name: 'Baixar imagem' })
  for (const [label, file, size] of [
    ['Feed', 'antes-e-depois-4x5.jpg', [1080, 1350]],
    ['Quadrado', 'antes-e-depois-1x1.jpg', [1080, 1080]],
    ['Stories', 'antes-e-depois-9x16.jpg', [1080, 1920]],
  ]) {
    await page.getByRole('radio', { name: new RegExp(`^${label}`) }).check()
    const downloading = page.waitForEvent('download')
    await save.click()
    const download = await downloading
    expect(download.suggestedFilename()).toBe(file)
    expect(await imageSize(page, download)).toEqual(size)
    await expect(page.getByText('Imagem baixada')).toBeVisible()
  }
  expect(await exportsLogged(api)).toBe(3)
  expect(appErrors(errors)).toEqual([])
})

test('arte: autorização revogada com a tela aberta barra a imagem na hora de gerar', async ({ page }) => {
  const errors = collectPageErrors(page)
  const api = await signIn(page)
  const { url, patient } = await patientWithPhotos(page, api)
  const signed = await authorizeImage(page, api, patient)
  await api.patch('/auth/me', CRO)
  await page.goto(`${url}?modo=publicar`)
  const save = page.getByRole('button', { name: 'Baixar imagem' })
  await expect(save).toBeEnabled()

  await api.post(`/consents/${signed.id}/revoke`)
  let downloads = 0
  page.on('download', () => downloads++)
  await save.click()
  await expect(page.getByRole('alert')).toContainText('O paciente não tem autorização de uso de imagem válida.')
  await expect(page.getByRole('list', { name: 'Antes de publicar' })).toContainText('Falta a autorização de uso de imagem')
  await expect(save).toBeDisabled()
  expect(downloads).toBe(0)
  expect(await exportsLogged(api)).toBe(0)
  expect(appErrors(errors).filter((line) => !line.includes('status of 409'))).toEqual([])
})

for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]]) {
  test(`evolução: comparação e arte cabem em ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const api = await signIn(page)
    const { url } = await patientWithPhotos(page, api)
    await page.goto(url)
    const fits = async (name) => {
      const box = await page.getByRole('img', { name }).boundingBox()
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      expect(box.height, 'cabe inteira na altura da tela').toBeLessThanOrEqual(height)
      expect(box.height, 'grande o bastante para comparar').toBeGreaterThan(Math.min(height, width) * 0.5)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
    await fits('Foto de antes')
    await page.getByRole('button', { name: 'Publicar' }).click()
    await fits(/^Prévia da arte/)
  })
}
