// node src/components/quickFind.check.mjs
import assert from 'node:assert/strict'
import { findPatients, namedPatient, quickFind } from './quickFind.js'

const patients = [
  { id: 1, full_name: 'Álvaro Prado', phone: '(11) 98148-1364', cpf: '52998224725' },
  { id: 2, full_name: 'Fernanda Lins', phone: '11 98185-1455', cpf: '' },
  { id: 3, full_name: 'Ana Fernandes', phone: '', cpf: '' },
  { id: 4, full_name: 'Paciente com dados ocultos #4', phone: '', cpf: '', anonymized_at: '2026-01-01' },
]
const screens = [
  { to: '/agenda', label: 'Agenda' },
  { to: '/financeiro', label: 'Financeiro' },
]
const find = (query, extra) => quickFind(query, { patients, screens, ...extra }).map((r) => r.to)

// Parte do nome, sem se importar com acento, maiúscula ou ordem. Quem começa pela palavra vem antes.
assert.deepEqual(find('alv'), ['/pacientes/1'])
assert.deepEqual(find('LINS fer'), ['/pacientes/2'])
assert.deepEqual(find('fer lins'), ['/pacientes/2']) // toda palavra tem de casar: Ana Fernandes não é Lins
assert.deepEqual(find('fern'), ['/pacientes/2', '/pacientes/3'])
assert.deepEqual(find('erna'), []) // só começo de palavra: meio de nome traz gente demais

// Nome e etapa na mesma busca: a ficha abre direto nela.
assert.deepEqual(find('fernanda evol'), ['/pacientes/2/evolucao'])
assert.deepEqual(find('fernanda termos'), ['/pacientes/2/prontuario'])
assert.deepEqual(quickFind('fernanda evol', { patients, screens })[0].step, 'Evolução')
assert.deepEqual(find('evolucao'), []) // a etapa sozinha não escolhe ninguém

// Telefone ou CPF, com ou sem pontuação.
assert.deepEqual(find('98185'), ['/pacientes/2'])
assert.deepEqual(find('(11) 98148-13'), ['/pacientes/1'])
assert.deepEqual(find('529.982'), ['/pacientes/1'])
assert.deepEqual(find('12'), [])

// Telas também, depois dos pacientes.
assert.deepEqual(find('fin'), ['/financeiro'])
assert.deepEqual(find('a'), ['/pacientes/1', '/pacientes/3', '/agenda'])

// Sem nada digitado: os abertos há pouco, na ordem, e as telas. Quem saiu da lista (arquivado) não aparece.
assert.deepEqual(find('  ', { recent: [3, 99, 1] }), ['/pacientes/3', '/pacientes/1', '/agenda', '/financeiro'])

// Lista grande: só os primeiros, e nunca duas chaves iguais.
const many = Array.from({ length: 40 }, (_, i) => ({ id: i + 10, full_name: `Ana ${i}`, phone: '', cpf: '' }))
const rows = quickFind('ana', { patients: many, screens })
assert.equal(rows.length, 7)
assert.equal(new Set(rows.map((r) => r.key)).size, 7)

// Só pacientes (escolher para quem é o horário): a palavra digitada é nome, nunca etapa.
const who = (query, max) => findPatients(query, patients, max).map((p) => p.id)
assert.deepEqual(who('fern'), [2, 3])
assert.deepEqual(who('98185'), [2])
assert.deepEqual(who('fernanda evol'), [])
assert.deepEqual(who('fern', 1), [2])
assert.deepEqual(who('  '), [])
assert.deepEqual(who('dados'), [], 'quem teve os dados ocultos não recebe horário nem orçamento novo')

// O nome inteiro digitado já diz quem é, se for de uma pessoa só.
assert.equal(namedPatient(' alvaro  prado ', patients)?.id, 1)
assert.equal(namedPatient('Fernanda', patients), null)
assert.equal(namedPatient('', patients), null)
assert.equal(namedPatient('Ana Fernandes', [...patients, { id: 9, full_name: 'ana fernandes' }]), null)

console.log('quickFind.check ok')
