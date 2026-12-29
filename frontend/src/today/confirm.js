// Mensagens prontas para o WhatsApp. Quem envia é a profissional; o procedimento nunca é citado: é dado de saúde.
import { daysBetween, ddmm, hhmm, weekday } from './dates.js'

function hello(name) {
  const first = String(name ?? '').trim().split(/\s+/)[0]
  return first ? `Olá, ${first}!` : 'Olá!'
}

function when(iso, today) {
  const day = weekday(iso)
  const ahead = daysBetween(today, new Date(iso))
  if (ahead === 0) return 'hoje'
  if (ahead === 1) return `amanhã, ${day}, ${ddmm(iso)}`
  return `${day.endsWith('feira') ? 'na' : 'no'} ${day}, ${ddmm(iso)}`
}

export const confirmMessage = ({ name, starts_at }, today = new Date()) =>
  `${hello(name)} Passando para confirmar seu horário ${when(starts_at, today)}, às ${hhmm(starts_at)}. Posso contar com você?`

export const reviewMessage = ({ name, applied_at }) =>
  `${hello(name)} Sua aplicação foi em ${ddmm(applied_at)}. Queria marcar uma revisão rápida para avaliar o resultado. ` +
  'Qual dia e horário ficam bons para você?'
