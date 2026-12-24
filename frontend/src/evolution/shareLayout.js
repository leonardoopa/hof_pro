// Arte de antes e depois: onde cai cada foto e cada texto, em pixels da imagem final. Só contas, sem canvas:
// quem desenha é ShareArt.jsx.

export const FORMATS = [
  { key: '4:5', label: 'Feed', width: 1080, height: 1350 },
  { key: '1:1', label: 'Quadrado', width: 1080, height: 1080 },
  { key: '9:16', label: 'Stories', width: 1080, height: 1920 },
]

const MARGIN = 44
const GAP = 4 // fio de papel entre as duas fotos
const CREDIT_SIZES = [34, 30, 26]
const CREDIT_LINE = 40
// Nos Stories os botões do Instagram cobrem o topo e a base: texto fica entre os dois.
const STORY = { top: 250, bottom: 340 }
const COLUMN = 330 // coluna de "Antes" e "Depois" quando as fotos ficam uma sobre a outra

/** Quebra o texto em linhas que cabem na largura. Palavra maior que a linha é partida: o crédito nunca é cortado. */
function wrap(text, fits) {
  const lines = ['']
  for (const word of text.split(' ')) {
    const joined = lines.at(-1) ? `${lines.at(-1)} ${word}` : word
    if (fits(joined)) {
      lines[lines.length - 1] = joined
      continue
    }
    if (lines.at(-1)) lines.push('')
    for (const letter of word) {
      if (fits(lines.at(-1) + letter)) lines[lines.length - 1] += letter
      else lines.push(letter)
    }
  }
  return lines
}

function creditText(credit, measure, width) {
  const size = CREDIT_SIZES.find((s) => measure(credit, s) <= width) ?? CREDIT_SIZES.at(-1)
  return { size, lines: wrap(credit, (text) => measure(text, size) <= width) }
}

/** measure(texto, tamanho) devolve a largura em px na letra do crédito. */
export function shareLayout(format, { focus, credit, measure }) {
  const { width, height } = FORMATS.find((f) => f.key === format)
  const text = creditText(credit, measure, width - 2 * MARGIN)
  const more = (text.lines.length - 1) * CREDIT_LINE
  const story = format === '9:16'
  const place = (last) => ({
    x: MARGIN,
    size: text.size,
    lines: text.lines.map((line, i) => ({ text: line, y: last - (text.lines.length - 1 - i) * CREDIT_LINE })),
  })

  // Rosto inteiro no feed: lado a lado, com a faixa de texto embaixo.
  if (focus === 'rosto' && !story) {
    const w = (width - GAP) / 2
    const h = height - 220 - more
    const photos = [0, w + GAP].map((x) => ({ x, y: 0, w, h }))
    return {
      width,
      height,
      photos,
      labels: photos.map((p, i) => ({ x: i ? p.x + 24 : MARGIN, y: h + 88, size: 72, align: 'left' })),
      dates: photos.map((p, i) => ({ x: i ? width - MARGIN : p.x + w - 24, y: h + 86, size: 30, align: 'right' })),
      rule: { x: MARGIN, y: h + 122, w: width - 2 * MARGIN },
      credit: place(height - 44),
    }
  }

  // Uma sobre a outra, encostadas na direita, com "Antes" e "Depois" na coluna da esquerda.
  const top = story ? STORY.top : 0
  const last = story ? height - STORY.bottom - 8 : height - 44
  const bottom = last - more - 66
  const h = (bottom - top - GAP) / 2
  const photos = [top, top + h + GAP].map((y) => ({ x: COLUMN, y, w: width - COLUMN, h }))
  return {
    width,
    height,
    photos,
    labels: photos.map((p) => ({ x: MARGIN, y: p.y + 92, size: 80, align: 'left' })),
    dates: photos.map((p) => ({ x: MARGIN, y: p.y + 142, size: 30, align: 'left' })),
    rule: null,
    credit: place(last),
  }
}
