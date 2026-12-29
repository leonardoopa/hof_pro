// Compara uma versão da anamnese com a anterior, e o formulário com o que está salvo.
// Verificação sem tela: node src/pages/anamnesisVersions.check.mjs
import { stamp } from './consentTerms.js'

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`

// Versão antiga não traz `question_kind`: é sim/não.
function answerText(a) {
  if (!a) return 'Sem resposta'
  if (a.question_kind === 'texto') return a.detail || 'Sem resposta'
  if (a.question_kind?.startsWith('escolha')) return a.choices.join(', ') || 'Sem resposta'
  if (a.answer == null) return 'Sem resposta'
  return a.answer ? `Sim: ${a.detail}` : 'Não'
}

/** Linhas de uma versão. `before` só vem preenchido no que mudou (texto vazio = observação em branco). */
export function versionRows(version, previous) {
  const row = (label, value, old) => ({ label, value, before: previous && old !== value ? old : null })
  const older = new Map(previous?.answers.map((a) => [a.question_id, a]))
  const kept = new Set(version.answers.map((a) => a.question_id))
  return [
    ...version.answers.map((a) => row(a.question_text, answerText(a), answerText(older.get(a.question_id)))),
    ...(previous?.answers ?? [])
      .filter((a) => !kept.has(a.question_id))
      .map((a) => row(a.question_text, answerText(null), answerText(a))),
    ...(version.notes || previous?.notes ? [row('Observações gerais', version.notes, previous?.notes ?? '')] : []),
  ]
}

export function changesLabel(rows, previous) {
  if (!previous) return 'Primeira versão guardada'
  return count(rows.filter((r) => r.before !== null).length, 'alteração', 'alterações')
}

/** Uma resposta do formulário como o servidor a guarda. "" = sem resposta. */
function stored({ kind, options }, a) {
  if (kind === 'texto') return a?.detail?.trim() ?? ''
  if (kind.startsWith('escolha')) return options.filter((option) => a?.choices?.includes(option)).join('\n')
  if (a?.answer == null) return ''
  return a.answer ? `Sim: ${a.detail.trim()}` : 'Não'
}

/** Quantas respostas mudaram desde o que está salvo; as observações contam como uma. Os dois lados: { answers: { id: resposta }, notes }. */
export const changesSince = (questions, saved, form) =>
  questions.filter((q) => stored(q, form.answers[q.id]) !== stored(q, saved.answers[q.id])).length + (form.notes === saved.notes ? 0 : 1)

/** O que falta, começando pelo que impede salvar. */
function missingText({ version, changes, undescribed, unanswered, signed }) {
  if (undescribed) return `Falta descrever ${count(undescribed, 'resposta “Sim”', 'respostas “Sim”')}.`
  if (unanswered) return unanswered === 1 ? 'Falta 1 pergunta de saúde.' : `Faltam ${unanswered} perguntas de saúde.`
  return version && !changes && !signed ? 'Falta a assinatura do paciente.' : ''
}

/** O que a barra de salvar diz: o que mudou ou quando foi salvo (what), desde quando (since) e o que falta (missing). */
export function saveState(form) {
  const { version, savedAt, changes, signed } = form
  const missing = missingText(form)
  if (changes) {
    const since = version ? ` desde a versão ${version}, de ${stamp(savedAt)}` : ''
    return { what: count(changes, 'alteração não salva', 'alterações não salvas'), since, missing }
  }
  const bySign = signed ? ', e assinada pelo paciente' : ''
  return { what: version ? `Versão ${version}, salva em ${stamp(savedAt)}${bySign}` : 'Nada salvo ainda', since: '', missing }
}

/** "12 de 15 respondidas, faltam 3." */
export function progressSentence(answered, total) {
  const left = total - answered
  if (!left) return `As ${total} perguntas estão respondidas.`
  return answered ? `${answered} de ${total} respondidas, ${left === 1 ? 'falta 1' : `faltam ${left}`}.` : `${total} perguntas a responder.`
}
