const letterOf = ({ full_name: name, anonymized_at: hidden }) => {
  const first = name.trim().normalize('NFD')[0]?.toUpperCase() ?? ''
  return !hidden && first >= 'A' && first <= 'Z' ? first : '#'
}

/** Pacientes em ordem alfabética, agrupados pela primeira letra. "#" fica por último: dados ocultos e nome sem letra. */
export function byLetter(patients) {
  const groups = new Map()
  for (const patient of [...patients].sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR'))) {
    const letter = letterOf(patient)
    if (!groups.has(letter)) groups.set(letter, [])
    groups.get(letter).push(patient)
  }
  return [...groups].sort(([a], [b]) => (a === '#') - (b === '#') || a.localeCompare(b))
}

const patientCount = (n) => `${n} ${n === 1 ? 'paciente' : 'pacientes'}`

/** A frase do alto da lista: quantos são e quantos estão sem anamnese; na busca e nos arquivados, só quantos. Lista vazia
    não tem frase: quem fala é a mensagem no lugar dela. */
export function patientsSentence(patients, { query = '', archived = false } = {}) {
  const total = patients.length
  if (!total) return ''
  if (query && archived) return `${total} ${total === 1 ? 'arquivado encontrado' : 'arquivados encontrados'}.`
  if (query) return `${patientCount(total)} ${total === 1 ? 'encontrado' : 'encontrados'}.`
  if (archived) return `${patientCount(total)} ${total === 1 ? 'arquivado' : 'arquivados'}.`
  const open = patients.filter((p) => !p.anamnesis_done).length
  const state = open ? 'sem anamnese' : 'com anamnese'
  if (total === 1) return `1 paciente, ${state}.`
  return `${patientCount(total)}, ${open && open < total ? open : 'todos'} ${state}.`
}
