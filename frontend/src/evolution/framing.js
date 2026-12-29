// Enquadramento das duas fotos no mesmo quadro: na comparação da tela e na arte de antes e depois.
import { apply, contain, similarity } from './alignment.js'

/**
 * O que a foto mostra, em distâncias entre os olhos (0 = altura dos olhos, positivo = para baixo). No rosto de
 * referência a sobrancelha fica em -0,4, a base do nariz em 0,7, os lábios em 1 e o queixo em 1,8.
 */
export const FOCUS = [
  { key: 'rosto', label: 'Rosto todo', middle: 0.3, height: 4, width: 2.7 },
  { key: 'superior', label: 'Terço superior', middle: -0.45, height: 1.6, width: 2.5 },
  { key: 'medio', label: 'Terço médio', middle: 0.35, height: 1.5, width: 2.5 },
  { key: 'inferior', label: 'Terço inferior', middle: 1.3, height: 1.4, width: 2.1 },
]

const cover = ({ w, h }, panel) => {
  const s = Math.max(panel.w / w, panel.h / h)
  return [s, 0, 0, s, (panel.w - w * s) / 2, (panel.h - h * s) / 2]
}

/** O quadro inteiro cai dentro da foto? Os quatro cantos bastam: os dois são convexos. */
function covers([a, b, c, d, e, f], photo, panel) {
  const k = a * d - b * c
  const back = [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k]
  return [0, panel.w].every((x) =>
    [0, panel.h].every((y) => {
      const p = apply(back, { x, y })
      return p.x >= 0 && p.y >= 0 && p.x <= photo.w && p.y <= photo.h
    }),
  )
}

const STEPS = Array.from({ length: 13 }, (_, i) => (i - 6) * 0.04)
const SHIFTS = STEPS.flatMap((dx) => STEPS.map((dy) => [dx, dy])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))

/**
 * Matrizes que põem cada foto no quadro. Com os olhos das duas, as duas ficam no mesmo tamanho, na mesma posição e
 * com os olhos no nível: a foto só é girada, ampliada e recortada. Se faltar foto na borda, o quadro anda um pouco e,
 * em último caso, aproxima, até onde os olhos ainda cabem. photo = { w, h, eyes: { a, b } | null }.
 */
export function placePair(before, after, panel, focus) {
  if (before.eyes && after.eyes) {
    const want = FOCUS.find((f) => f.key === focus)
    const base = Math.min(panel.h / want.height, panel.w / want.width)
    for (let zoom = 1; zoom < 1.82; zoom += 0.04) {
      const gap = base * zoom
      for (const [dx, dy] of SHIFTS) {
        const x = panel.w * (0.5 + dx)
        const y = panel.h * (0.5 + dy) - want.middle * gap
        const target = { a: { x: x - gap / 2, y }, b: { x: x + gap / 2, y } }
        const matrices = [before, after].map((photo) => similarity(photo.eyes, target))
        if (matrices.every(Boolean) && covers(matrices[0], before, panel) && covers(matrices[1], after, panel)) {
          return { matrices, aligned: true }
        }
      }
    }
  }
  return { matrices: [cover(before, panel), cover(after, panel)], aligned: false }
}

const SCREEN = 1200 // largura do quadro da comparação na tela
const scaled = (matrix, k) => matrix.map((n) => n * k)

/**
 * Quadro da comparação na tela: { w, h, matrices, aligned }. Alinhada, mostra o recorte escolhido. Sem alinhar, ou sem
 * recorte que caiba nas duas, a foto "antes" aparece inteira, com a "depois" por cima dela.
 */
export function compareView(before, after, { align, focus }) {
  const panel = focus === 'rosto' ? { w: SCREEN, h: SCREEN * 1.25 } : { w: SCREEN * 1.25, h: (SCREEN * 1.25) / 1.5 }
  const pair = align && placePair(before, after, panel, focus)
  if (pair?.aligned) return { ...panel, ...pair }

  const k = Math.min(1, SCREEN / before.w)
  const over = align && before.eyes && after.eyes ? similarity(after.eyes, before.eyes) : null
  return {
    w: Math.round(before.w * k),
    h: Math.round(before.h * k),
    matrices: [[k, 0, 0, k, 0, 0], scaled(over ?? contain(after.w, after.h, before.w, before.h), k)],
    aligned: Boolean(over),
  }
}
