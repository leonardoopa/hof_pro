import { useRef } from 'react'
import { useMedia } from '../../components/useMedia'
import { formatBRL } from '../../finance/money'
import { formatAmount } from '../../planning/regions'
import { COMPACT, useFrame } from './frames'
import Scene from './Scene'
import './record.css'

const countOf = (n) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`
const dayOf = (date) => date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
/** Até dois nomes por extenso; com mais, o primeiro e quantos faltam. */
const shortOf = (words) => (words.length > 2 ? `${words[0]} e mais ${words.length - 1}` : words.join(' e '))

/** Uma linha por tratamento, com a cor dele. */
const Rows = ({ rows }) => (
  <ul>
    {rows.map(([key, name, value]) => (
      <li key={key}>
        <i style={{ background: `var(--t-${key})` }} />
        <span>{name}</span>
        <b className="num">{value}</b>
      </li>
    ))}
  </ul>
)

const Statement = ({ big, children }) => (
  <>
    <b className="figure">{big}</b>
    <p>{children}</p>
  </>
)

/** As cinco peças da ficha, na ordem em que saem do rosto. `brief` é a linha única do celular. */
function piecesOf(points, journey) {
  const many = journey.length > 1
  const next = journey.reduce((a, b) => (b.back < a.back ? b : a))
  const marks = journey.map((j) => ({ ...j, count: points.filter((p) => p.treatment === j.key).length }))
  const terms = shortOf(journey.map((j, i) => (i ? j.term.toLowerCase() : j.term)))
  const total = formatBRL(journey.reduce((sum, j) => sum + j.total, 0))
  return [
    { key: 'pontos', name: 'Pontos', brief: marks.length > 2 ? `${points.length} em ${marks.length} tratamentos` : marks.map((j) => `${j.count} de ${j.label}`).join(' e '), full: <Rows rows={marks.map((j) => [j.key, j.label, countOf(j.count)])} /> },
    { key: 'lote', name: many ? 'Lotes baixados' : 'Lote baixado', brief: shortOf(journey.map((j) => j.lot)), full: <Rows rows={journey.map((j) => [j.key, j.lot, `restam ${formatAmount(j.left)} ${j.unit}`])} /> },
    { key: 'termo', name: many ? 'Termos assinados' : 'Termo assinado', brief: terms, full: <Statement big="Clara Nunes">{terms}</Statement> },
    { key: 'retorno', name: 'Próximo retorno', brief: `${dayOf(next.back)} de ${next.back.getFullYear()}`, full: <Statement big={dayOf(next.back)}>de {next.back.getFullYear()}, {next.label}</Statement> },
    { key: 'total', name: 'Orçamento', brief: total, full: <b className="figure">{total}</b> },
  ]
}

function Pieces({ points, journey }) {
  const narrow = useMedia(COMPACT)
  const ring = useRef(null)
  // As peças giram em volta do mesmo eixo do rosto, mais à frente do que ele.
  useFrame(({ scenes, pose }) => {
    if (scenes.ficha.on) ring.current.style.setProperty('--yaw', pose.yaw.toFixed(3))
  })
  return (
    <div className="lp-pieces" ref={ring}>
      {piecesOf(points, journey).map(({ key, name, brief, full }, i) => (
        <div key={key} className={`lp-piece ${key}`} data-fly style={{ '--i': i }}>
          <h3>{name}</h3>
          {narrow ? <p>{brief}</p> : full}
        </div>
      ))}
      <p className="lp-note">
        <span>Paciente fictícia.</span> <span>Lotes e preços de exemplo.</span>
      </p>
    </div>
  )
}

export default function Record({ points, journey }) {
  return (
    <Scene
      id="ficha"
      side="center"
      className="lp-record"
      title={points.length ? `Tudo isso saiu de ${countOf(points.length)} no rosto.` : 'Marque um ponto no rosto e a ficha se monta aqui.'}
    >
      {points.length > 0 && <Pieces points={points} journey={journey} />}
    </Scene>
  )
}
