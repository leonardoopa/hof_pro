// As pendências em palavras e por paciente, para a tela Pendências.
const LEVELS = [['alta', 'alta', 'altas'], ['media', 'média', 'médias'], ['baixa', 'baixa', 'baixas']]

/** "4 pendências de prioridade alta, 1 média e 3 baixas." */
export function pendingSentence(counts) {
  const parts = LEVELS.filter(([key]) => counts[key] > 0).map(([key, one, many], i) => {
    const n = counts[key]
    return i ? `${n} ${n === 1 ? one : many}` : `${n} ${n === 1 ? 'pendência' : 'pendências'} de prioridade ${one}`
  })
  return parts.length ? `${new Intl.ListFormat('pt-BR').format(parts)}.` : 'Tudo em dia!'
}

/** Um grupo por paciente, na ordem da lista: [{ patient_id, patient_name, items }]. Pelo id: dados ocultos têm todos o mesmo nome. */
export function byPatient(items) {
  const groups = new Map()
  for (const item of items) {
    const { patient_id, patient_name } = item
    if (!groups.has(patient_id)) groups.set(patient_id, { patient_id, patient_name, items: [] })
    groups.get(patient_id).items.push(item)
  }
  return [...groups.values()]
}
