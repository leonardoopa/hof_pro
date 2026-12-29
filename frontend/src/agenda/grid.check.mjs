// node src/agenda/grid.check.mjs
import assert from 'node:assert/strict'
import { agendaSentence, dayRows, durationText, firstFree, freeOf, hoursOf, lanesOf, nowOffset, place, slotAt, startsOf, weekOf, weekTitle } from './grid.js'

const at = (day, time) => new Date(`${day}T${time}:00`)
const appt = (id, day, from, to, extra) => ({ id, starts_at: at(day, from).toISOString(), ends_at: at(day, to).toISOString(), status: 'agendado', patient_id: 1, ...extra })
const time = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const span = (slot) => [time(slot.starts_at), time(slot.ends_at)]

// Semana de segunda a domingo, inclusive para quem está no domingo.
const days = weekOf(at('2026-12-24', '15:00'))
assert.deepEqual(days.map((d) => d.getDate()), [21, 22, 23, 24, 25, 26, 27])
assert.equal(weekOf(at('2026-12-27', '23:30'))[0].getDate(), 21)
const now = at('2026-12-24', '14:30')
assert.equal(weekTitle(days, now), '21 a 27 de dezembro')
assert.equal(weekTitle(weekOf(at('2026-12-30', '09:00')), now), '28 de dezembro a 3 de janeiro de 2027')

// Grade das 7h às 21h. Agendamento fora dela estica a grade em vez de sumir.
const d = '2026-12-24'
assert.deepEqual(hoursOf([]), { from: 7, to: 21 })
assert.deepEqual(hoursOf([appt(1, d, '06:30', '07:30'), appt(2, d, '20:30', '22:15')]), { from: 6, to: 23 })
assert.deepEqual(hoursOf([{ ...appt(1, d, '23:00', '23:30'), ends_at: at('2026-12-25', '00:30').toISOString() }]), { from: 7, to: 24 })
assert.deepEqual(place(appt(1, d, '09:15', '10:00'), 7), { top: 2.25, span: 0.75 })

// Linha do agora: em horas desde o começo da grade; fora dela não aparece.
assert.equal(nowOffset(now, { from: 7, to: 21 }), 7.5)
assert.equal(nowOffset(at(d, '07:00'), { from: 7, to: 21 }), 0)
assert.equal(nowOffset(at(d, '06:59'), { from: 7, to: 21 }), null)
assert.equal(nowOffset(at(d, '21:01'), { from: 7, to: 21 }), null)

// Quem se sobrepõe (cancelado à mostra) divide a largura; quem não encosta em ninguém fica com ela toda.
const lanes = lanesOf([appt(1, d, '09:00', '10:00'), appt(2, d, '09:30', '10:30', { status: 'cancelado' }), appt(3, d, '10:30', '11:00')])
assert.deepEqual([lanes.get(1), lanes.get(2), lanes.get(3)], [{ lane: 0, lanes: 2 }, { lane: 1, lanes: 2 }, { lane: 0, lanes: 1 }])

// Tocar num ponto livre sugere uma hora, ou menos se o próximo começa antes; dentro de um ocupado, começa no fim dele.
const booked = [appt(1, d, '09:00', '09:20'), appt(2, d, '10:00', '11:00'), appt(3, d, '11:00', '12:00'), appt(4, d, '15:00', '16:00', { status: 'cancelado' })]
assert.deepEqual(span(slotAt(at(d, '13:00'), booked)), ['13:00', '14:00'])
assert.deepEqual(span(slotAt(at(d, '09:30'), booked)), ['09:30', '10:00'])
assert.deepEqual(span(slotAt(at(d, '09:00'), booked)), ['09:20', '10:00'])
assert.deepEqual(span(slotAt(at(d, '10:30'), booked)), ['12:00', '13:00'])
assert.deepEqual(span(slotAt(at(d, '15:00'), booked)), ['15:00', '16:00']) // cancelado não ocupa

// Primeiro horário livre do dia, para o teclado: das 8h em diante; hoje, só do agora em diante.
assert.deepEqual(span(firstFree(at('2026-12-28', '00:00'), [], now)), ['08:00', '09:00'])
assert.deepEqual(span(firstFree(at(d, '00:00'), booked, at(d, '09:05'))), ['09:30', '10:00'])
assert.deepEqual(span(firstFree(at(d, '00:00'), booked, at(d, '09:40'))), ['12:00', '13:00'])
const full = Array.from({ length: 12 }, (_, i) => appt(i, '2026-12-28', `${String(8 + i).padStart(2, '0')}:00`, `${String(9 + i).padStart(2, '0')}:00`))
assert.deepEqual(span(firstFree(at('2026-12-28', '00:00'), full, now)), ['20:00', '21:00'])

// O que há no período, numa frase. Cancelado não conta.
assert.equal(agendaSentence([], now), 'Nenhum atendimento.')
assert.equal(agendaSentence([appt(1, d, '16:00', '17:00')], now), '1 atendimento, a confirmar.')
assert.equal(agendaSentence([appt(1, d, '16:00', '17:00', { status: 'confirmado' })], now), '1 atendimento.')
assert.equal(
  agendaSentence([appt(1, d, '09:00', '10:00'), appt(2, d, '16:00', '17:00'), appt(3, d, '17:00', '18:00'), appt(4, d, '18:00', '19:00', { status: 'cancelado' })], now),
  '3 atendimentos, 2 a confirmar e 1 sem registro.',
)

// Trechos livres do dia, das 8h às 20h, de meia hora ou mais. Hoje, da próxima meia hora em diante; dia que passou não tem.
const gaps = (day, items, at_ = now) => freeOf(at(day, '00:00'), items, at_).map((g) => [time(g.from), time(g.to)])
const next = '2026-12-28'
assert.deepEqual(gaps(next, []), [['08:00', '20:00']])
assert.deepEqual(gaps(next, [appt(1, next, '09:00', '10:20'), appt(2, next, '10:40', '12:00'), appt(3, next, '15:00', '16:00', { status: 'cancelado' })]), [['08:00', '09:00'], ['12:00', '20:00']])
assert.deepEqual(gaps(next, [appt(1, next, '07:00', '08:30'), appt(2, next, '19:00', '21:00')]), [['08:30', '19:00']])
assert.deepEqual(gaps(d, booked, at(d, '09:05')), [['09:30', '10:00'], ['12:00', '20:00']])
assert.deepEqual(gaps(d, [], at(d, '19:40')), [])
assert.deepEqual(gaps('2026-12-23', []), [])

// O dia em ordem para a lista: quem já começou, a marca do agora, e só então o que está livre.
const rowsOf = (day, items, at_) => dayRows(at(day, '00:00'), items, at_).map((r) => (r.kind === 'visit' ? r.item.id : r.kind === 'now' ? 'agora' : `livre ${time(r.from)}`))
assert.deepEqual(rowsOf(d, booked, at(d, '10:00')), [1, 2, 'agora', 3, 'livre 12:00', 4])
assert.deepEqual(rowsOf(next, [appt(1, next, '09:00', '20:00')], now), ['livre 08:00', 1])
assert.deepEqual(rowsOf('2026-12-23', [appt(1, '2026-12-23', '09:00', '10:00')], now), [1])
assert.deepEqual(rowsOf(d, [], at(d, '21:00')), ['agora'])

// Inícios livres para uma duração: o começo do trecho e cada meia hora dele em que ela cabe inteira.
const starts = (minutes, items = booked, at_ = at(d, '09:05'), day = d) => startsOf(at(day, '00:00'), items, at_, minutes)
assert.deepEqual(starts(30).slice(0, 4), ['09:30', '12:00', '12:30', '13:00'])
assert.deepEqual(starts(60).slice(0, 2), ['12:00', '12:30'])
assert.equal(starts(60).at(-1), '19:00')
assert.deepEqual(starts(30, [appt(1, next, '08:00', '10:20'), appt(2, next, '11:30', '20:00')], now, next), ['10:20', '10:30', '11:00'])
assert.deepEqual(starts(60, [], at(d, '19:30')), [])

// Duração como se fala, sem separar o número da unidade.
assert.deepEqual([20, 60, 90, 120, 135].map((m) => durationText(m).replaceAll('\u00a0', ' ')), ['20 min', '1 h', '1 h 30', '2 h', '2 h 15'])
assert.ok(!durationText(90).includes(' '))

console.log('grid.check ok')
