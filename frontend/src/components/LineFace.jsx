import { LINE_FACE, LINE_FACE_BOX } from '../planning/lineFace'
import { treatmentColor } from '../planning/regions'

const { width: W, height: H } = LINE_FACE_BOX

// Traço e ponto na unidade do desenho: quanto menor o rosto na tela, mais grossos eles precisam ser.
// Os tamanhos pequenos mostram só a cabeça e as linhas principais.
const SIZES = {
  mini: { line: 19, dot: 33, box: '112 48 532 728', short: true },
  small: { line: 11, dot: 25, box: '96 40 564 760', short: true },
  medium: { line: 5, dot: 15, box: `0 0 ${W} ${H}` },
  large: { line: 2.7, dot: 11, box: `0 0 ${W} ${H}` },
}

/**
 * Rosto em traço com os pontos do plano por cima (points: faceMapPoints). Com title é uma imagem com nome; sem, é
 * decoração e o leitor de tela pula. Trocar os pontos move cada um até a nova posição. children: outras marcas em SVG,
 * nas medidas do desenho (756 x 870).
 */
export default function LineFace({ points = [], size = 'medium', title, className = '', draw = false, children }) {
  const { line, dot, box, short } = SIZES[size]
  return (
    <svg
      viewBox={box}
      className={`line-face ${draw ? 'draw' : ''} ${className}`.trim()}
      {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
    >
      <g className="lf-lines">
        {LINE_FACE.filter((l) => !short || l.mini).map((l, i) =>
          l.fill ? (
            <path key={l.key} d={l.d} className="lf-fill" fillOpacity={l.fill} style={{ '--i': i }} />
          ) : (
            <path key={l.key} d={l.d} strokeWidth={line * l.weight} pathLength={draw ? 1 : undefined} style={{ '--i': i }} />
          ),
        )}
      </g>
      {points.map((p, i) => (
        <circle
          key={i}
          r={dot}
          className="lf-point"
          style={{ transform: `translate(${p.x * W}px, ${p.y * H}px)`, fill: treatmentColor(p.treatment), '--i': i }}
        />
      ))}
      {children}
    </svg>
  )
}
