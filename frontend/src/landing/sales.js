// A assinatura é combinada pelo WhatsApp: a conversa abre com o pedido já escrito.
import { formatBRL } from '../finance/money.js'
import { waNumber } from '../returns/message.js'

export const SALES_PHONE = '+55 81 99625-7747' // com DDD; fica à vista de todos no site
export const MONTHLY = 3990
export const YEARLY = 39999

const PLANS = {
  mensal: ` no plano mensal, ${formatBRL(MONTHLY)} por mês`,
  anual: ` no plano anual, ${formatBRL(YEARLY)} por ano`,
}

export const salesLink = (plan) =>
  `https://wa.me/${waNumber(SALES_PHONE)}?text=${encodeURIComponent(`Olá! Quero assinar o HOF PRO${PLANS[plan] ?? ''}.`)}`
