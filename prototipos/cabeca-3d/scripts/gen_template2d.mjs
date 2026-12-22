// Roda o buildTemplate do HOF PRO sobre o rosto canônico do MediaPipe e grava templates/canonical-2d.json.
// Uso: node scripts/gen_template2d.mjs  (ou make catalog)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildTemplate } from '../vendor/hof_pro/template.js'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')

// Função pura: lê o rosto canônico e devolve os pontos 2D normalizados (0..1), sem gravar nada.
export function genTemplate2d() {
  const rosto = JSON.parse(readFileSync(join(raiz, 'vendor', 'hof_pro', 'canonical-face.json'), 'utf8'))
  const { width, height, landmarks } = rosto
  const points = buildTemplate(landmarks, width, height).map(({ region, side, point_key, x, y }) => ({
    region,
    side,
    point_key,
    x,
    y,
  }))
  return { width, height, points }
}

// Só grava quando o script é chamado direto; importar a função (nos testes) não escreve nada.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const destino = join(raiz, 'templates', 'canonical-2d.json')
  mkdirSync(dirname(destino), { recursive: true })
  const template = genTemplate2d()
  writeFileSync(destino, JSON.stringify(template, null, 2) + '\n')
  console.log(`${template.points.length} pontos -> templates/canonical-2d.json`)
}
