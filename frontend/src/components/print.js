// Impressão dos documentos do paciente: nome do arquivo e rodapé das folhas. Verificação: node src/components/print.check.mjs
import { useEffect } from 'react'

/** Nome do arquivo PDF. Só durante a impressão: na aba do navegador o nome do paciente não aparece. */
export function usePrintTitle(name) {
  useEffect(() => {
    if (!name) return
    let onScreen
    const before = () => {
      onScreen = document.title
      document.title = name
    }
    const after = () => (document.title = onScreen)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [name])
}

/** Rodapé de cada página impressa: o que é a folha, de quem e o número dela. O texto nunca vira regra de CSS. */
export function pageRule(text) {
  const safe = text.replace(/[\p{Cc}]+/gu, ' ').replace(/["\\]/g, '\\$&')
  const type = "font-family: 'Figtree', sans-serif; font-size: 9pt; color: #645a77;"
  return `@page {
  @bottom-left { content: "${safe}"; ${type} }
  @bottom-right { content: counter(page) " de " counter(pages); ${type} }
}`
}
