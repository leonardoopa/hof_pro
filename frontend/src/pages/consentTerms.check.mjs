// Situação dos termos e dias da rastreabilidade, sem tela: node src/pages/consentTerms.check.mjs
import assert from 'node:assert/strict'
import { shortCode, stamp, statusText, termRows, termsSentence, traceDays } from './consentTerms.js'

const at = (day, time = '10:05') => new Date(`${day}T${time}:00`).toISOString()
assert.equal(stamp(at('2026-12-18', '22:15')), '18/12/2026, 22:15')
assert.equal(shortCode('0123456789abcdef'.repeat(4)), '0123456789ab')

const term = (kind, version = 1) => ({ kind, version, title: kind })
const signature = (kind, over = {}) => ({ kind, version: 1, signed_at: at('2026-12-10'), revoked_at: null, ...over })
const rows = (...args) => termRows(...args).map((r) => [r.term.kind, r.state])

// O que falta vem primeiro, depois o que ficou numa versão anterior; o assinado fecha a lista, na ordem em que veio.
const terms = [term('bioestimulador'), term('botox', 2), term('outro'), term('preenchimento')]
const some = [signature('bioestimulador'), signature('botox'), signature('preenchimento')]
assert.deepEqual(rows(terms, some), [['outro', 'falta'], ['botox', 'anterior'], ['bioestimulador', 'assinado'], ['preenchimento', 'assinado']])

// Vale a assinatura mais recente que não foi revogada; a API manda da mais nova para a mais antiga.
const again = [signature('botox', { version: 2, signed_at: at('2026-12-20') }), signature('botox')]
assert.deepEqual(rows([term('botox', 2)], again), [['botox', 'assinado']])
assert.equal(statusText(termRows([term('botox', 2)], again)[0]), 'Assinado em 20/12/2026, 10:05')
assert.equal(statusText(termRows([term('botox', 2)], [signature('botox')])[0]), 'Assinado na versão 1, em 10/12/2026, 10:05. O texto já está na versão 2.')
assert.equal(statusText(termRows([term('botox')], [])[0]), 'Falta assinar')

// A autorização de imagem é opcional e vale até ser revogada, mesmo assinada num texto anterior.
const image = (over, version = 1) => termRows([term('uso_imagem', version)], over ? [signature('uso_imagem', over)] : [])[0]
assert.deepEqual([image().state, statusText(image())], ['falta', 'Sem autorização'])
assert.deepEqual([image({}, 2).state, statusText(image({}, 2))], ['assinado', 'Assinado em 10/12/2026, 10:05, na versão 1'])
const revoked = image({ revoked_at: at('2026-12-11', '08:00') })
assert.deepEqual([revoked.state, statusText(revoked)], ['revogado', 'Autorização revogada em 11/12/2026, 08:00'])

const say = (...states) => termsSentence(states.map((state) => ({ state })))
assert.equal(say('falta'), 'Falta assinar o termo do plano mais recente.')
assert.equal(say('falta', 'falta'), 'Falta assinar os 2 termos do plano mais recente.')
assert.equal(say('falta', 'anterior', 'assinado'), 'Falta assinar 1 dos 3 termos do plano mais recente.')
assert.equal(say('assinado'), 'O termo do plano mais recente está assinado.')
assert.equal(say('assinado', 'assinado'), 'Os 2 termos do plano mais recente estão assinados.')
assert.equal(say('anterior'), 'O termo do plano mais recente está assinado, numa versão anterior do texto.')
assert.equal(say('anterior', 'assinado'), 'Os 2 termos do plano mais recente estão assinados, 1 deles numa versão anterior do texto.')

// Rastreabilidade: um bloco por dia, do mais novo para o mais antigo, e as regiões de cima para baixo do rosto.
const use = (id, applied_at, region, amount, treatment = 'botox') => ({ id, applied_at, region, amount, treatment, point_key: '' })
const days = traceDays([
  use(9, at('2026-12-09', '15:40'), 'mento', 1, 'preenchimento'),
  use(8, at('2026-12-09'), 'glabela', 4.5),
  use(7, at('2026-12-09'), 'testa', 4),
  use(6, at('2026-12-09'), 'testa', 3),
  use(2, at('2026-06-02', '09:00'), 'masseter', 20),
])
assert.deepEqual(days.map((d) => [d.day, d.rows.map((r) => r.id)]), [['09/12/2026', [6, 7, 8, 9]], ['02/06/2026', [2]]])
assert.equal(days[0].text, '11,5 U de Botox e 1 ml de preenchimento em 4 aplicações, às 10:05 e 15:40')
assert.equal(days[1].text, '20 U de Botox em 1 aplicação, às 09:00')
assert.deepEqual(traceDays([]), [])

console.log('consentTerms ok')
