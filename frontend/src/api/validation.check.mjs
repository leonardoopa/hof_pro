import assert from 'node:assert/strict'
import { explain } from './validation.js'

const at = (...loc) => ['body', ...loc]

// O nome do campo como está na tela, e a regra em português.
assert.equal(explain({ loc: at('full_name'), type: 'string_too_short', ctx: { min_length: 2 } }), 'Nome completo: use pelo menos 2 caracteres.')
assert.equal(explain({ loc: at('license_number'), type: 'string_too_long', ctx: { max_length: 40 } }), 'Registro no CRO: use no máximo 40 caracteres.')
assert.equal(explain({ loc: at('brand'), type: 'string_too_short', ctx: { min_length: 1 } }), 'Marca: preencha este campo.')
assert.equal(explain({ loc: at('birth_date'), type: 'date_from_datetime_parsing', msg: 'Input should be a valid date' }), 'Nascimento: data inválida.')
assert.equal(explain({ loc: at('starts_at'), type: 'datetime_parsing' }), 'Início: data ou horário inválido.')
assert.equal(explain({ loc: at('email'), type: 'value_error', msg: 'value is not a valid email address: An email address must have an @-sign.' }), 'E-mail: endereço inválido.')
assert.equal(explain({ loc: at('email'), type: 'extra_forbidden' }), 'E-mail: não pode ser alterado aqui.')

// Dentro de uma lista vale o campo, com a posição que a pessoa vê (começa em 1).
assert.equal(explain({ loc: at('items', 2, 'quantity'), type: 'greater_than', ctx: { gt: 0 } }), 'Quantidade (item 3): precisa ser maior que 0.')
assert.equal(explain({ loc: at('points', 0, 'amount'), type: 'less_than_equal', ctx: { le: 200 } }), 'Quantidade (item 1): não pode passar de 200.')
assert.equal(explain({ loc: at('items'), type: 'too_short', ctx: { min_length: 1 } }), 'Itens: inclua pelo menos 1.')

// Mensagem escrita por nós no servidor chega como foi escrita.
assert.equal(explain({ loc: ['body'], type: 'value_error', msg: 'Value error, Informe um paciente ou o nome do novo paciente.' }), 'Informe um paciente ou o nome do novo paciente.')

// Campo ou regra que a tela não conhece: nada de nome técnico nem de inglês.
assert.equal(explain({ loc: at('algum_campo'), type: 'missing', msg: 'Field required' }), 'Preencha este campo.')
assert.equal(explain({ loc: at('full_name'), type: 'regra_nova', msg: 'Something odd' }), 'Nome completo: valor inválido.')
assert.equal(explain({ loc: at('algum_campo'), type: 'regra_nova' }), 'Um dos valores enviados é inválido.')

console.log('validation: ok')
