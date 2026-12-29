// Confere os tokens: node src/styles/tokens.check.mjs
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const here = new URL('./', import.meta.url)
const read = (url) => readFileSync(url, 'utf8')
const tokens = read(new URL('tokens.css', here)).replace(/\/\*[\s\S]*?\*\//g, '')

const block = (selector) => {
  const start = tokens.indexOf(selector)
  assert.ok(start >= 0, `faltou ${selector}`)
  const open = tokens.indexOf('{', start)
  return tokens.slice(open + 1, tokens.indexOf('}', open))
}
const vars = (css) => Object.fromEntries([...css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))

const light = vars(block(':root {'))
const chosen = vars(block(":root[data-theme='dark']"))
const system = vars(block(":root:not([data-theme='light'])"))
assert.deepEqual(chosen, system, 'os dois blocos escuros têm de ser iguais')
for (const [name, value] of Object.entries(light)) if (name.startsWith('--paper-')) assert.equal(value, light[name.replace('paper-', '')], `${name} tem de ser o valor do claro`)
// O papel é branco: na impressão valem as cores claras, com qualquer tema na tela.
assert.match(tokens, /@media screen \{\s*:root\[data-theme='dark'\]/, 'o escuro escolhido só vale na tela')
assert.match(tokens, /@media screen and \(prefers-color-scheme: dark\) \{\s*:root:not/, 'o escuro do sistema só vale na tela')

// Contraste WCAG AA de cada texto sobre o fundo em que ele aparece, nos dois temas.
const channel = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const luminance = (hex) => {
  const [r, g, b] = hex.match(/[\da-f]{2}/gi).map((h) => channel(parseInt(h, 16) / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const PAIRS = [
  ...['--bg', '--surface', '--surface-soft'].flatMap((bg) => [['--text', bg], ['--muted', bg], ['--primary-strong', bg]]),
  ...['--ok', '--warn', '--danger'].flatMap((c) => [[c, `${c}-soft`], [c, '--surface'], ['--text', `${c}-soft`]]),
  ['--text', '--frame'], ['--frame-muted', '--frame'], ['--field-text', '--field'], ['--field-muted', '--field'],
  ['--text', '--primary-soft'], ['--muted', '--primary-soft'], ['--primary-strong', '--primary-soft'],
  ['--text', '--studio-low'], ['--muted', '--studio-low'], ['--muted', '--studio'], ['--warn', '--studio-low'], ['--warn', '--studio'], ['--warn', '--bg'],
  ['--paper-text', '--paper'], ['--paper-muted', '--paper'], ['--paper-text', '--paper-surface-soft'], ['--paper-primary-strong', '--paper-primary-soft'],
  ['--on-primary', '--primary'], ['--on-primary', '--primary-strong'], ['--toast-text', '--toast-bg'],
  ...['botox', 'preenchimento', 'bioestimulador', 'skinbooster', 'outro'].map((t) => ['--on-t', `--t-${t}`]),
]
for (const [name, theme] of [['claro', light], ['escuro', { ...light, ...chosen }]]) {
  for (const [ink, ground] of PAIRS) {
    const ratio = contrast(theme[ink], theme[ground])
    assert.ok(ratio >= 4.5, `${name}: ${ink} sobre ${ground} tem contraste ${ratio.toFixed(2)}`)
  }
}

// Toda variável usada existe, nos tokens ou no próprio componente, e nenhuma letra fica abaixo de 12 px.
const src = new URL('../', here)
const files = readdirSync(src, { recursive: true }).filter((f) => /\.(css|jsx?)$/.test(f))
const sources = files.map((f) => [f, read(new URL(f, src))])
const local = new Set(sources.flatMap(([, css]) => [...css.matchAll(/(?:^|[\s{;('"])(--[\w-]+)['"]?\s*:/g)].map((m) => m[1])))
for (const [file, text] of sources) {
  for (const [, name] of text.matchAll(/var\((--[\w-]+)\s*\)/g)) assert.ok(local.has(name), `${file} usa ${name}, que não existe`)
  if (!file.endsWith('.css')) continue
  for (const [rule, size] of text.matchAll(/font-size:\s*([\d.]+)px/g)) assert.ok(Number(size) >= 12, `${file}: ${rule}`)
}

console.log(`tokens: ok (${PAIRS.length * 2} contrastes, ${files.length} arquivos)`)
