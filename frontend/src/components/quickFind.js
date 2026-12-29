import { STEPS } from '../pages/patientSteps.js'

// Busca rápida: pacientes pelo nome, telefone ou CPF, etapas da ficha e telas do menu. Roda no navegador, sobre a lista
// que a tela de pacientes já usa.
const MAX_PATIENTS = 7
const RECENT_KEY = 'hofpro.recent'

const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const words = (text) => plain(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const digits = (text) => text.replace(/\D/g, '')
const starts = (list, typed) => list.some((word) => word.startsWith(typed))

const row = (patient, step) => ({
  key: `paciente-${patient.id}`,
  to: `/pacientes/${patient.id}${step ? `/${step.to}` : ''}`,
  label: patient.full_name,
  step: step?.label,
  patient,
})
const page = (screen) => ({ key: screen.to, to: screen.to, label: screen.label, screen })

/** Cada palavra digitada tem de começar uma palavra do nome; uma delas pode ser a etapa ("ana evol"). */
function matchName(patient, typed, steps = STEPS) {
  const name = words(patient.full_name)
  let step = null
  let named = false
  for (const word of typed) {
    if (starts(name, word)) {
      named = true
      continue
    }
    const found = !step && word.length >= 3 && steps.find((s) => starts(words(s.label), word))
    if (!found) return null
    step = found
  }
  return named ? { ...row(patient, step), rank: name[0]?.startsWith(typed[0]) ? 0 : 1 } : null
}

function matchNumber(patient, number) {
  const found = digits(patient.phone ?? '').includes(number) || (patient.cpf ?? '').startsWith(number)
  return found ? { ...row(patient), rank: 0 } : null
}

function matches(query, patients, steps) {
  const typed = words(query)
  const number = /\p{L}/u.test(query) ? '' : digits(query)
  const match = number ? (p) => number.length >= 3 && matchNumber(p, number) : (p) => matchName(p, typed, steps)
  const found = typed.length ? patients.map(match).filter(Boolean) : []
  return found.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label, 'pt-BR'))
}

const seen = (ids, patients) => ids.map((id) => patients.find((p) => p.id === id)).filter(Boolean)

/** [{ key, to, label, step?, patient? | screen? }]. Sem nada digitado: os pacientes abertos há pouco e as telas. */
export function quickFind(query, { patients, screens, recent = [] }) {
  const typed = words(query)
  if (!typed.length) return [...seen(recent, patients).map((p) => row(p)), ...screens.map(page)]
  const pages = screens.filter((s) => typed.every((word) => starts(words(s.label), word)))
  return [...matches(query, patients, STEPS).slice(0, MAX_PATIENTS), ...pages.map(page)]
}

const reachable = (patients) => patients.filter((p) => !p.anonymized_at)

/** Só pacientes, para escolher de quem é o horário ou o orçamento; quem teve os dados ocultos fica de fora. Sem nada
    digitado, os abertos há pouco (`recent`). */
export const findPatients = (query, patients, max = MAX_PATIENTS, recent = []) =>
  (words(query).length ? matches(query, reachable(patients), []).map((found) => found.patient) : seen(recent, reachable(patients))).slice(0, max)

/** Quem tem exatamente o nome digitado, se for uma pessoa só. Nulo quando ainda falta escolher. */
export function namedPatient(typed, patients) {
  const name = words(typed).join(' ')
  const same = name ? reachable(patients).filter((p) => words(p.full_name).join(' ') === name) : []
  return same.length === 1 ? same[0] : null
}

/** Pacientes abertos nesta aba, do mais novo ao mais antigo. Guarda só o número da ficha, e some ao fechar a aba. */
export function recentPatients() {
  try {
    return JSON.parse(sessionStorage.getItem(RECENT_KEY)) ?? []
  } catch {
    return []
  }
}

export function rememberPatient(id) {
  try {
    sessionStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentPatients().filter((seen) => seen !== id)].slice(0, 5)))
  } catch {
    /* sem armazenamento: a busca abre sem os recentes */
  }
}
