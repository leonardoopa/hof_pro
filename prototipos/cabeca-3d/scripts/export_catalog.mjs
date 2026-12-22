// Exporta o catálogo de regiões e tratamentos do HOF PRO para templates/catalog.json.
// Uso: node scripts/export_catalog.mjs  (ou make catalog)
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { REGIONS, TREATMENTS } from '../vendor/hof_pro/regions.js'

// igual a VOLUME_GAIN em simulate.js
const VOLUME_GAIN = { preenchimento: 1, bioestimulador: 0.6, skinbooster: 0.3, outro: 0.8 }

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')

// Função pura: monta o catálogo em memória, sem tocar no disco.
export function exportCatalog() {
  return {
    regions: REGIONS.map(({ key, label, group, bilateral, points }) => ({
      key,
      label,
      group,
      bilateral,
      points: { ...points },
    })),
    treatments: TREATMENTS.map(({ key, label, unit, color }) => ({ key, label, unit, color })),
    volume_gain: { ...VOLUME_GAIN },
  }
}

// Só grava quando o script é chamado direto; importar a função (nos testes) não escreve nada.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const destino = join(raiz, 'templates', 'catalog.json')
  mkdirSync(dirname(destino), { recursive: true })
  const catalogo = exportCatalog()
  writeFileSync(destino, JSON.stringify(catalogo, null, 2) + '\n')
  console.log(`${catalogo.regions.length} regiões, ${catalogo.treatments.length} tratamentos -> templates/catalog.json`)
}
