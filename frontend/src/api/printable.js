import figtree from '../assets/fonts/figtree.woff2'
import jost from '../assets/fonts/jost.woff2'

const face = (family, weight, file) =>
  `@font-face{font-family:${family};font-weight:${weight};src:url("${new URL(file, window.location.origin)}") format("woff2")}`

/** Página impressa pelo servidor (backend/api/printing.py): abre como blob, longe dos estilos do app, então as letras entram
 *  aqui, com o endereço completo. */
export const withFonts = (html) =>
  html.replace('</head>', () => `<style>${face('Figtree', '400 700', figtree)}${face('Jost', '200 500', jost)}</style></head>`)
