// node src/evolution/shareLayout.check.mjs
import assert from 'node:assert/strict'
import { FOCUS } from './framing.js'
import { FORMATS, shareLayout } from './shareLayout.js'

// Sem canvas no Node: largura média por letra, folgada de propósito.
const measure = (text, size) => text.length * size * 0.56
const SHORT = 'Ana Souza, Cirurgiã-Dentista, CRO-SP 12345'
const LONG = `${'Maria Aparecida de Albuquerque '.repeat(5).trim()}, ${'Cirurgiã-Dentista e Harmonização '.repeat(2).trim()}, CRO-SP 12345`
const NO_SPACES = `${'a'.repeat(150)}, CRO-SP 12345`
const STORY_TEXT = { top: 250, bottom: 1920 - 340 } // fora daqui os botões do Instagram cobrem o texto

for (const { key, width, height } of FORMATS) {
  for (const { key: focus } of FOCUS) {
    for (const credit of [SHORT, LONG, NO_SPACES]) {
      const at = `${key}, ${focus}, crédito de ${credit.length} letras`
      const art = shareLayout(key, { focus, credit, measure })
      assert.deepEqual([art.width, art.height], [width, height], at)

      // Duas fotos do mesmo tamanho, dentro da imagem e uma sem cobrir a outra.
      const [a, b] = art.photos
      assert.deepEqual([a.w, a.h], [b.w, b.h], at)
      for (const p of art.photos) assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= width && p.y + p.h <= height, at)
      assert.ok(a.x + a.w < b.x || a.y + a.h < b.y, `${at}: fotos sobrepostas`)
      assert.ok(a.w * a.h * 2 >= width * height * 0.35, `${at}: fotos pequenas`)

      // O crédito inteiro, legível, dentro da imagem e fora das fotos.
      const { x, size, lines } = art.credit
      assert.equal(lines.map((l) => l.text).join('').replaceAll(' ', ''), credit.replaceAll(' ', ''), at)
      assert.ok(size >= 24, `${at}: letra de ${size}`)
      const photosEnd = Math.max(...art.photos.map((p) => p.y + p.h))
      for (const line of lines) {
        assert.ok(x > 0 && x + measure(line.text, size) <= width - x, `${at}: "${line.text}" passa da largura`)
        assert.ok(line.y - size >= photosEnd && line.y + size * 0.3 <= height, `${at}: linha em ${line.y}`)
      }

      // "Antes" e "Depois" (com a data) também não caem sobre as fotos.
      for (const text of [...art.labels, ...art.dates]) {
        const right = text.align === 'right' ? text.x : text.x + 6 * text.size * 0.56
        const inside = art.photos.some((p) => right > p.x && text.x < p.x + p.w && text.y > p.y && text.y - text.size < p.y + p.h)
        assert.ok(!inside, `${at}: texto sobre a foto`)
      }
      if (key === '9:16') {
        for (const y of [...art.labels, ...art.dates].map((t) => t.y - t.size)) assert.ok(y >= STORY_TEXT.top, `${at}: topo`)
        assert.ok(lines.at(-1).y <= STORY_TEXT.bottom, `${at}: base`)
      }
    }
  }
}

console.log('shareLayout.check ok')
