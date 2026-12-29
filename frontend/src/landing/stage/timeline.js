export const clamp01 = (v) => Math.min(1, Math.max(0, v))

/** Quanto de `v` já andou entre `from` e `to`, de 0 a 1. */
export const span = (v, from, to) => clamp01((v - from) / (to - from))

/** Suave nas duas pontas. */
export const ease = (t) => t * t * (3 - 2 * t)

export const mix = (a, b, t) => a + (b - a) * t
