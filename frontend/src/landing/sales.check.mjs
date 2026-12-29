import assert from 'node:assert/strict'
import { waNumber } from '../returns/message.js'
import { SALES_PHONE, salesLink } from './sales.js'

const text = (plan) => new URL(salesLink(plan)).searchParams.get('text').replace(/\s/g, ' ')
assert.equal(text(), 'Olá! Quero assinar o HOF PRO.')
assert.equal(text('mensal'), 'Olá! Quero assinar o HOF PRO no plano mensal, R$ 39,90 por mês.')
assert.equal(text('anual'), 'Olá! Quero assinar o HOF PRO no plano anual, R$ 399,99 por ano.')

// Sem número, "Assinar" abre o WhatsApp sem destinatário: a página não pode ir ao ar assim.
assert.match(waNumber(SALES_PHONE), /^55\d{10,11}$/, 'Preencha SALES_PHONE em src/landing/sales.js com o WhatsApp das assinaturas.')
