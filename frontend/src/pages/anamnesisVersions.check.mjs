// Verificação da comparação entre versões (sem runner no projeto): node src/pages/anamnesisVersions.check.mjs
import assert from 'node:assert/strict'
import { changesLabel, changesSince, progressSentence, saveState, versionRows } from './anamnesisVersions.js'

const answer = (question_id, question_text, value, detail = '') => ({ question_id, question_text, answer: value, detail })
const version = (answers, notes = '') => ({ answers, notes })

const first = version([answer(1, 'Alergia?', false), answer(2, 'Fuma?', true, '10 por dia')], 'Obs')

// A primeira versão mostra o que tem, sem nada marcado como alterado.
assert.deepEqual(versionRows(first, undefined), [
  { label: 'Alergia?', value: 'Não', before: null },
  { label: 'Fuma?', value: 'Sim: 10 por dia', before: null },
  { label: 'Observações gerais', value: 'Obs', before: null },
])
assert.equal(changesLabel(versionRows(first, undefined), undefined), 'Primeira versão guardada')

// Resposta invertida e só a descrição trocada contam; o que não mudou fica sem `before`.
const edited = version([answer(1, 'Alergia?', true, 'Dipirona'), answer(2, 'Fuma?', true, '5 por dia')], 'Obs')
const rows = versionRows(edited, first)
assert.deepEqual(rows, [
  { label: 'Alergia?', value: 'Sim: Dipirona', before: 'Não' },
  { label: 'Fuma?', value: 'Sim: 5 por dia', before: 'Sim: 10 por dia' },
  { label: 'Observações gerais', value: 'Obs', before: null },
])
assert.equal(changesLabel(rows, first), '2 alterações')

// Pergunta reescrita sem mudar a resposta não é alteração, e a linha usa o texto desta versão.
const reworded = versionRows(version([answer(1, 'Tem alergia?', false)]), version([answer(1, 'Alergia?', false)]))
assert.deepEqual(reworded, [{ label: 'Tem alergia?', value: 'Não', before: null }])
assert.equal(changesLabel(reworded, first), '0 alterações')

// Resposta nova e resposta que saiu aparecem, com o texto de onde ela existe.
const previous = version([answer(1, 'Alergia?', true, 'Dipirona')])
assert.deepEqual(versionRows(version([answer(2, 'Fuma?', false)]), previous), [
  { label: 'Fuma?', value: 'Não', before: 'Sem resposta' },
  { label: 'Alergia?', value: 'Sem resposta', before: 'Sim: Dipirona' },
])

// Observação: entra, sai, muda; em branco nas duas versões não vira linha.
const notes = (now, before) => versionRows(version([], now), version([], before))
assert.deepEqual(notes('Nova', ''), [{ label: 'Observações gerais', value: 'Nova', before: '' }])
assert.deepEqual(notes('', 'Velha'), [{ label: 'Observações gerais', value: '', before: 'Velha' }])
assert.equal(changesLabel(notes('', 'Velha'), version([])), '1 alteração')
assert.deepEqual(notes('', ''), [])
assert.deepEqual(versionRows(version([]), undefined), [])

// Tipos novos: texto, escolhas e não respondida. A versão antiga (só sim/não, sem `question_kind`) continua comparável.
const typed = (question_id, question_text, question_kind, extra = {}) => ({
  question_id, question_text, question_kind, answer: null, detail: '', choices: [], ...extra,
})
const oldVersion = version([answer(2, 'Fuma?', false)])
const newVersion = version([
  typed(10, 'Queixa?', 'texto', { detail: 'Sulco marcado' }),
  typed(11, 'Melhorar?', 'escolha_multipla', { choices: ['Volume', 'Contorno'] }),
  typed(12, 'Resultado?', 'escolha_unica', { choices: ['Muito natural'] }),
  typed(13, 'Expectativas?', 'texto'),
  typed(2, 'Fuma?', 'sim_nao', { answer: false }),
])
assert.deepEqual(versionRows(newVersion, oldVersion), [
  { label: 'Queixa?', value: 'Sulco marcado', before: 'Sem resposta' },
  { label: 'Melhorar?', value: 'Volume, Contorno', before: 'Sem resposta' },
  { label: 'Resultado?', value: 'Muito natural', before: 'Sem resposta' },
  { label: 'Expectativas?', value: 'Sem resposta', before: null },
  { label: 'Fuma?', value: 'Não', before: null },
])

// O que mudou no formulário desde o que está salvo, contado como o servidor compara: em branco vale sem resposta.
const asked = [
  { id: 1, kind: 'sim_nao', section: 'saude' },
  { id: 2, kind: 'texto', section: 'pre_procedimento' },
  { id: 3, kind: 'escolha_multipla', section: 'pre_procedimento', options: ['Volume', 'Contorno'] },
]
const savedForm = { answers: { 1: { answer: false, detail: '', choices: [] }, 3: { answer: null, detail: '', choices: ['Volume', 'Contorno'] } }, notes: 'Obs' }
const changed = (answers, notes = 'Obs') => changesSince(asked, savedForm, { answers: { ...savedForm.answers, ...answers }, notes })
assert.equal(changed({}), 0)
assert.equal(changed({ 1: { answer: true, detail: '' } }), 1)
assert.equal(changed({ 1: { answer: true, detail: '' }, 2: { detail: 'Sulco' } }, ''), 3)
assert.equal(changed({ 1: { answer: false, detail: '' } }), 0, 'voltar à resposta salva não é alteração')
assert.equal(changed({ 2: { detail: '  ' } }), 0)
assert.equal(changed({ 3: { choices: ['Contorno', 'Volume'] } }), 0, 'a ordem dos cliques não conta')
assert.equal(changed({ 3: { choices: ['Contorno'] } }), 1)
assert.equal(changed({}, 'Obs '), 1, 'nas observações o servidor compara letra por letra')

// A barra de salvar diz o que mudou, quando foi salvo e o que falta, do que impede salvar para o que vem depois.
const savedAt = new Date('2026-12-23T22:15:00').toISOString()
const bar = (over) => {
  const { what, since, missing } = saveState({ version: 2, savedAt, changes: 0, undescribed: 0, unanswered: 0, signed: false, ...over })
  return [`${what}${since}.`, missing]
}
assert.deepEqual(bar({ version: null, savedAt: null, unanswered: 15 }), ['Nada salvo ainda.', 'Faltam 15 perguntas de saúde.'])
assert.deepEqual(bar({ version: null, savedAt: null, changes: 1, unanswered: 1 }), ['1 alteração não salva.', 'Falta 1 pergunta de saúde.'])
assert.deepEqual(bar({ changes: 2, undescribed: 1, unanswered: 3 }), ['2 alterações não salvas desde a versão 2, de 23/12/2026, 22:15.', 'Falta descrever 1 resposta “Sim”.'])
assert.deepEqual(bar({ changes: 2, undescribed: 2 })[1], 'Falta descrever 2 respostas “Sim”.')
assert.deepEqual(bar({}), ['Versão 2, salva em 23/12/2026, 22:15.', 'Falta a assinatura do paciente.'])
assert.deepEqual(bar({ signed: true }), ['Versão 2, salva em 23/12/2026, 22:15, e assinada pelo paciente.', ''])
assert.deepEqual(bar({ signed: true, unanswered: 1 }), ['Versão 2, salva em 23/12/2026, 22:15, e assinada pelo paciente.', 'Falta 1 pergunta de saúde.'])
assert.deepEqual(bar({ changes: 1, signed: true })[1], '', 'com alteração, a assinatura só volta a ser assunto depois de salvar')

assert.equal(progressSentence(0, 15), '15 perguntas a responder.')
assert.equal(progressSentence(12, 15), '12 de 15 respondidas, faltam 3.')
assert.equal(progressSentence(14, 15), '14 de 15 respondidas, falta 1.')
assert.equal(progressSentence(15, 15), 'As 15 perguntas estão respondidas.')

console.log('anamnesisVersions ok')
