import assert from 'node:assert/strict'
import { pageRule } from './print.js'

// Toda página impressa diz de quem é: folha solta de prontuário precisa voltar ao lugar. O nome entra como texto no CSS.
const css = pageRule('Ficha de Ana "Nina" \\ Souza\n}')
assert.ok(css.includes('content: "Ficha de Ana \\"Nina\\" \\\\ Souza }"'), css)
assert.ok(css.includes('counter(page) " de " counter(pages)'))

console.log('print: ok')
