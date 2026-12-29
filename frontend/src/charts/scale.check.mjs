import assert from 'node:assert/strict'
import { REGIONS } from '../planning/regions.js'
import { bubblesOf } from './regionBubbles.js'
import { barShare, bubbleRadius, settle } from './scale.js'

// sem dado nenhum o máximo é zero: nada aparece, e nada vira NaN
assert.equal(bubbleRadius(0, 0), 0)
assert.equal(bubbleRadius(3, 0), 0)
assert.equal(barShare(0, 0), 0)
assert.equal(barShare(-200, 500), 0, 'estorno maior que o recebido não tem barra')

// a área é proporcional ao valor: quatro vezes mais aplicações, o dobro do raio
assert.equal(bubbleRadius(8, 8, { smallest: 5, largest: 60 }), 60)
assert.equal(bubbleRadius(2, 8, { smallest: 5, largest: 60 }), 30)
assert.equal(bubbleRadius(1, 5000, { smallest: 14, largest: 60 }), 14, 'um valor pequeno continua à vista')
assert.equal(barShare(50, 100), 0.5)
assert.ok(barShare(1, 5000) > 0.02, 'uma aplicação não some ao lado de um mês cheio')

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const clear = (marks) => marks.every((a, i) => marks.every((b, j) => j <= i || far(a, b) >= a.r + b.r - 1))

// círculos que cairiam um sobre o outro se afastam só o que falta; o que já cabe não sai do lugar
const pair = settle([{ x: 100, y: 100, r: 40 }, { x: 100, y: 130, r: 40 }, { x: 400, y: 100, r: 20 }])
assert.ok(clear(pair))
assert.equal(pair[0].x, 100)
assert.ok(pair[0].y < 100 && pair[1].y > 130)
assert.deepEqual([pair[2].x, pair[2].y], [400, 100])
assert.ok(clear(settle([{ x: 50, y: 50, r: 10 }, { x: 50, y: 50, r: 10 }])), 'mesmo ponto de partida também se separa')

const rows = [
  { region: 'glabela', treatment: 'botox', applications: 9 },
  { region: 'testa', treatment: 'botox', applications: 9 },
  { region: 'boca', treatment: 'preenchimento', applications: 6 },
  { region: 'masseter', treatment: 'botox', applications: 6 },
  { region: 'masseter', treatment: 'bioestimulador', applications: 2 },
]
const bubbles = bubblesOf(rows)
assert.equal(bubbles.length, 7, 'região dos dois lados tem um círculo em cada lado')
assert.ok(clear(bubbles))
const [right, left] = ['D', 'E'].map((side) => bubbles.find((b) => b.region === 'masseter' && b.treatment === 'botox' && b.side === side))
assert.ok(right.x < 378 && left.x > 378, 'direito do paciente à esquerda da imagem')
assert.ok(Math.abs(right.r - left.r) < 1e-9 && Math.abs(right.x + left.x - 750) < 30, 'os dois lados iguais')
const testa = bubbles.find((b) => b.region === 'testa')
assert.ok(Math.abs(testa.r / right.r - Math.sqrt(9 / 3)) < 1e-9, 'cada lado leva metade das aplicações')
assert.ok(bubbles.every((b, i) => !i || b.r <= bubbles[i - 1].r), 'os maiores vêm primeiro, por baixo')

// um mês com tudo: todas as regiões, dois tratamentos, e ninguém longe do lugar nem fora do desenho
const full = bubblesOf(REGIONS.flatMap(({ key }, i) => ['botox', 'preenchimento'].map((treatment) => ({ region: key, treatment, applications: 1 + ((i * 7) % 12) }))))
assert.equal(full.length, REGIONS.reduce((n, r) => n + (r.bilateral ? 4 : 2), 0))
assert.ok(full.every((b) => b.x > b.r && b.x < 756 - b.r && b.y > b.r && b.y < 870 - b.r), 'dentro do desenho')
assert.ok(full.every((b) => far(b, b.home) < 110), `perto da região: ${Math.max(...full.map((b) => Math.round(far(b, b.home))))}`)
assert.deepEqual(bubblesOf([]), [])
assert.deepEqual(bubblesOf([{ region: 'regiao_antiga', treatment: 'botox', applications: 3 }]), [], 'região fora do catálogo só aparece na tabela')
console.log('scale.check ok')
