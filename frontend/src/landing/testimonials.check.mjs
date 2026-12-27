// Confere que os depoimentos de exemplo ficam fora da versão publicada: node src/landing/testimonials.check.mjs
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { build } from 'vite'

const { output } = await build({ root: join(import.meta.dirname, '../..'), logLevel: 'silent', build: { write: false } })
const code = output.map((file) => file.code ?? '').join('')
assert.match(code, /Um plano, com tudo dentro\./, 'a página pública está no pacote')
for (const name of ['Beatriz Camargo', 'Rafael Nogueira', 'Lívia Tavares']) assert.ok(!code.includes(name), `${name} foi para o pacote`)

console.log('depoimentos: ok')
