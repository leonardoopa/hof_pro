// Célula de CSV: aspas escapadas e, para texto que o Excel/Sheets leria como fórmula
// (começa com = + - @ ou tab/CR), um apóstrofo na frente para neutralizar a injeção.
export function csvCell(value) {
  let text = String(value ?? '')
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

/** Baixa um CSV feito no navegador: BOM para o Excel reconhecer UTF-8 e ponto e vírgula entre as colunas. */
export function downloadCsv(filename, header, rows) {
  const text = [header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
