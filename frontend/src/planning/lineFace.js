// O rosto de referência em traço fino: o mesmo retrato de reference-face.jpg, desenhado em linha no peso do logotipo.
// Fica no mesmo sistema de coordenadas da foto (756 x 870), então um ponto do plano cai no mesmo lugar nos dois.
//
// Olhos, sobrancelhas, nariz, boca e contorno passam pelos pontos do MediaPipe guardados em fixtures/reference-face.json
// (lineFace.check.mjs confere); cabelo, orelhas e pescoço foram traçados sobre a foto. Trocou a foto? Refaça estes pontos.
import { MODEL_FACE } from './modelFace.js'

export const LINE_FACE_BOX = { width: MODEL_FACE.naturalWidth, height: MODEL_FACE.naturalHeight }

const r1 = (n) => Math.round(n * 10) / 10

/**
 * Curva suave que passa por todos os pontos (Catmull-Rom convertida em Bézier). Ponto com terceiro valor é canto:
 * a curva chega e sai dele sem arredondar.
 */
export function smooth(points, closed = false) {
  const at = (i) => (closed ? points[(i + points.length) % points.length] : points[Math.min(points.length - 1, Math.max(0, i))])
  let d = `M${r1(points[0][0])} ${r1(points[0][1])}`
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const c1 = p1[2] ? p1 : [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = p2[2] ? p2 : [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${[c1[0], c1[1], c2[0], c2[1], p2[0], p2[1]].map(r1).join(' ')}`
  }
  return closed ? `${d}Z` : d
}

// Pontos de controle, em px da foto. "D" é o lado direito do paciente (esquerda da imagem).
export const FEATURES = {
  contorno: [[173, 398], [173, 437], [176, 480], [183, 526], [191, 572], [203, 620], [220, 660], [241, 690], [267, 716], [299, 740], [336, 756], [375, 762], [413, 754], [450, 739], [482, 716], [509, 690], [530, 659], [546, 620], [557, 570], [566, 524], [571, 480], [574, 437], [575, 398]],
  // Sobrancelha e pálpebra superior são formas cheias que afinam nas pontas: cauda, borda de cima, cabeça, borda de baixo.
  sobrancelha_d: [[196, 386, 1], [215, 363], [243, 354], [282, 359], [327, 369], [338, 390], [285, 376], [250, 371], [225, 376]],
  sobrancelha_e: [[556, 382, 1], [535, 359], [507, 351], [469, 356], [423, 367], [412, 389], [465, 374], [501, 367], [526, 372]],
  palpebra_d: [[229, 414, 1], [250, 413], [275, 407], [292, 409], [309, 417], [323, 437, 1], [306, 422], [290, 416], [274, 415], [260, 417], [242, 428]],
  palpebra_e: [[519, 412, 1], [499, 411], [474, 405], [457, 408], [440, 416], [426, 436, 1], [443, 421], [459, 415], [475, 413], [489, 415], [506, 426]],
  olho_inf_d: [[244, 430], [264, 440], [278, 441], [293, 440], [308, 438], [323, 437]],
  olho_inf_e: [[505, 428], [485, 438], [471, 440], [456, 439], [442, 437], [426, 436]],
  labio_sup: [[299, 632], [317, 619], [331, 610], [354, 602], [375, 607], [396, 602], [418, 610], [432, 619], [447, 634]],
  labio_inf: [[299, 632], [306, 641], [316, 652], [332, 663], [351, 671], [374, 673], [397, 671], [416, 663], [431, 652], [441, 642], [447, 634]],
  boca: [[299, 632], [318, 633], [342, 634], [357, 632], [374, 635], [392, 632], [407, 634], [428, 634], [447, 634]],
}

const TRACED = {
  cabeca: [[146, 398], [141, 345], [147, 275], [170, 208], [210, 152], [262, 108], [318, 80], [380, 70], [436, 76], [490, 101], [539, 143], [577, 198], [600, 262], [606, 330], [602, 396]],
  raiz: [[176, 400], [182, 350], [200, 298], [236, 252], [284, 220], [336, 203], [381, 197], [426, 203], [476, 221], [521, 252], [554, 298], [571, 350], [575, 398]],
  risca: [[384, 71], [383, 120], [380, 160], [381, 197]],
  orelha_d: [[147, 396], [133, 398], [132, 432], [140, 485], [154, 533], [172, 558], [188, 556]],
  orelha_e: [[602, 395], [612, 399], [612, 434], [603, 487], [590, 533], [574, 557], [560, 556]],
  pescoco_d: [[232, 682], [229, 742], [214, 797], [184, 842], [150, 870]],
  pescoco_e: [[520, 678], [522, 742], [539, 797], [572, 842], [606, 870]],
  mecha_d1: [[378, 88], [318, 106], [252, 156], [200, 232], [168, 330]],
  mecha_d2: [[379, 120], [326, 134], [262, 180], [214, 246], [178, 330]],
  mecha_d3: [[379, 156], [330, 166], [276, 196], [226, 248]],
  mecha_e1: [[390, 88], [446, 106], [508, 156], [556, 232], [584, 330]],
  mecha_e2: [[386, 120], [438, 134], [498, 180], [542, 246], [576, 330]],
  mecha_e3: [[384, 156], [432, 166], [486, 196], [532, 248]],
  prega_d: [[250, 402], [266, 396], [284, 395], [304, 401], [318, 412]],
  prega_e: [[498, 400], [484, 394], [466, 393], [447, 399], [432, 410]],
  dorso_d: [[344, 412], [351, 446], [351, 486], [345, 512]],
  dorso_e: [[408, 412], [401, 446], [401, 486], [407, 512]],
  asa_d: [[327, 520], [318, 538], [321, 553], [333, 557]],
  asa_e: [[425, 520], [434, 538], [431, 553], [419, 557]],
  narina_d: [[337, 556], [348, 550], [360, 557]],
  narina_e: [[415, 556], [404, 550], [392, 557]],
  ponta: [[361, 562], [376, 567], [391, 562]],
  queixo: [[352, 704], [374, 709], [396, 704]],
  clavicula_d: [[262, 772], [292, 822], [330, 870]],
  clavicula_e: [[488, 772], [460, 822], [424, 870]],
}

const stroke = (key, points, extra) => ({ key, d: smooth(points), weight: 1, ...extra })
const fill = (key, points, extra) => ({ key, d: smooth(points, true), fill: 1, ...extra })
// A massa do cabelo é a cabeça ida e a raiz volta: o recorte do rosto fica livre.
const ring = (outer, inner) => `${smooth(outer)}L${inner.at(-1).join(' ')}${smooth([...inner].reverse()).replace(/^M[^C]+/, '')}Z`

/**
 * Linhas na ordem de desenho. `weight` é relativo ao traço do desenho; `fill` é a opacidade de uma forma cheia;
 * `mini` marca o que entra no desenho pequeno (lista, avatar), onde o detalhe viraria borrão.
 */
export const LINE_FACE = [
  { key: 'cabelo', d: ring(TRACED.cabeca, TRACED.raiz), fill: 0.16, mini: true },
  stroke('cabeca', TRACED.cabeca, { mini: true }),
  stroke('raiz', TRACED.raiz, { mini: true }),
  stroke('risca', TRACED.risca, { weight: 0.7 }),
  ...['mecha_d1', 'mecha_d2', 'mecha_d3', 'mecha_e1', 'mecha_e2', 'mecha_e3'].map((k) => stroke(k, TRACED[k], { weight: 0.45 })),
  stroke('orelha_d', TRACED.orelha_d, { mini: true }),
  stroke('orelha_e', TRACED.orelha_e, { mini: true }),
  stroke('contorno', FEATURES.contorno, { mini: true }),
  stroke('pescoco_d', TRACED.pescoco_d, { mini: true }),
  stroke('pescoco_e', TRACED.pescoco_e, { mini: true }),
  stroke('clavicula_d', TRACED.clavicula_d, { weight: 0.45 }),
  stroke('clavicula_e', TRACED.clavicula_e, { weight: 0.45 }),
  fill('sobrancelha_d', FEATURES.sobrancelha_d, { mini: true }),
  fill('sobrancelha_e', FEATURES.sobrancelha_e, { mini: true }),
  stroke('prega_d', TRACED.prega_d, { weight: 0.5 }),
  stroke('prega_e', TRACED.prega_e, { weight: 0.5 }),
  { key: 'iris_d', d: 'M268.2 415.5A16.5 16.5 0 1 0 291.8 415.5', weight: 0.8 },
  { key: 'iris_e', d: 'M458.4 413.3A16.5 16.5 0 1 0 481.6 413.3', weight: 0.8 },
  { key: 'pupila_d', d: 'M286 426a6 6 0 1 1-12 0a6 6 0 1 1 12 0Z', fill: 1 },
  { key: 'pupila_e', d: 'M476 424a6 6 0 1 1-12 0a6 6 0 1 1 12 0Z', fill: 1 },
  fill('palpebra_d', FEATURES.palpebra_d, { mini: true }),
  fill('palpebra_e', FEATURES.palpebra_e, { mini: true }),
  stroke('olho_inf_d', FEATURES.olho_inf_d, { weight: 0.6 }),
  stroke('olho_inf_e', FEATURES.olho_inf_e, { weight: 0.6 }),
  stroke('dorso_d', TRACED.dorso_d, { weight: 0.45 }),
  stroke('dorso_e', TRACED.dorso_e, { weight: 0.45 }),
  stroke('asa_d', TRACED.asa_d, { weight: 0.8 }),
  stroke('asa_e', TRACED.asa_e, { weight: 0.8 }),
  stroke('narina_d', TRACED.narina_d, { weight: 1.2, mini: true }),
  stroke('narina_e', TRACED.narina_e, { weight: 1.2, mini: true }),
  stroke('ponta', TRACED.ponta, { weight: 0.7 }),
  { key: 'labios', d: `${smooth(FEATURES.labio_sup)}${smooth([...FEATURES.labio_inf].reverse()).replace(/^M[^C]+/, '')}Z`, fill: 0.2, mini: true },
  stroke('labio_sup', FEATURES.labio_sup, { weight: 0.8 }),
  stroke('labio_inf', FEATURES.labio_inf, { weight: 0.8 }),
  stroke('boca', FEATURES.boca, { mini: true }),
  stroke('queixo', TRACED.queixo, { weight: 0.5 }),
]
