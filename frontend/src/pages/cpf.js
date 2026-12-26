// CPF do paciente: a API guarda e devolve só os dígitos; a tela mostra 000.000.000-00.

export const onlyDigits = (text) => String(text ?? '').replace(/\D/g, '')

/** Formata enquanto digita: aceita colar com ou sem pontuação e para em 11 dígitos (14 caracteres). */
export function maskCpf(text) {
  const d = onlyDigits(text).slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

export const formatCpf = (digits) => (digits ? maskCpf(digits) : '')

function checkDigit(digits) {
  const weight = digits.length + 1
  const total = [...digits].reduce((sum, d, i) => sum + Number(d) * (weight - i), 0)
  const rest = (total * 10) % 11
  return rest === 10 ? 0 : rest
}

/** O número digitado numa busca é um CPF? Com os pontos e o traço dele, sim; só com dígitos, quando os verificadores conferem
    (um celular com DDD também tem 11). */
export function isTypedCpf(text) {
  const typed = text.trim()
  return /^\d{3}[. ]?\d{3}[. ]?\d{3}[- ]?\d{2}$/.test(typed) && (/\D/.test(typed) || isValidCpf(typed))
}

/** Mesma regra do backend: 11 dígitos, verificadores certos e nada de sequência repetida (111.111.111-11). */
export function isValidCpf(text) {
  const d = onlyDigits(text)
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  return checkDigit(d.slice(0, 9)) === Number(d[9]) && checkDigit(d.slice(0, 10)) === Number(d[10])
}
