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
