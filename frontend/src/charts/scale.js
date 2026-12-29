// Contas dos gráficos, sem tela. Valor zero ou máximo zero não desenha nada.

/** Raio de um círculo com ÁREA proporcional ao valor. Abaixo de `smallest` ele não diminui: precisa continuar à vista. */
export function bubbleRadius(value, max, { smallest = 14, largest = 56 } = {}) {
  if (!(value > 0) || !(max > 0)) return 0
  return Math.max(smallest, largest * Math.sqrt(Math.min(value / max, 1)))
}

/** Altura da barra, de 0 a 1. Um valor pequeno ao lado de um grande ainda deixa um risco visível. */
export function barShare(value, max) {
  if (!(value > 0) || !(max > 0)) return 0
  return Math.max(0.03, Math.min(value / max, 1))
}

/**
 * Afasta círculos que cairiam um sobre o outro, só o que falta: quem é menor cede mais, e todos são puxados de volta ao
 * próprio lugar. Cada passada usa as posições da anterior, então lados espelhados continuam espelhados.
 */
export function settle(marks, { gap = 3, pull = 0.02, steps = 400 } = {}) {
  let at = marks.map(({ x, y }) => ({ x, y }))
  for (let step = 0; step < steps; step++) {
    const back = step < steps * 0.75 ? pull : 0 // no fim, só separar
    let moved = false
    at = at.map((p, i) => {
      let [dx, dy] = [0, 0]
      for (let j = 0; j < marks.length; j++) {
        if (j === i) continue
        const [ux, uy] = [p.x - at[j].x, p.y - at[j].y]
        const d = Math.hypot(ux, uy)
        const over = marks[i].r + marks[j].r + gap - d
        if (over <= 0) continue
        const share = (over * marks[j].r) / (marks[i].r + marks[j].r)
        // no mesmo ponto não há para onde empurrar: um sobe e o outro desce
        dx += d ? (ux / d) * share : 0
        dy += d ? (uy / d) * share : i < j ? -share : share
      }
      if (dx || dy) moved = true
      return { x: p.x + dx * 0.6 + (marks[i].x - p.x) * back, y: p.y + dy * 0.6 + (marks[i].y - p.y) * back }
    })
    if (!moved && step > 0) break
  }
  return marks.map((m, i) => ({ ...m, ...at[i] }))
}
