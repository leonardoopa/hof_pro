import { useRef } from 'react'
import { ease, span } from '../stage/timeline'
import { useStage } from '../stage/useStage'
import Screen from './Screen'
import './occlusion.css'

const END = 200 // segundos: o cronômetro para em 03:20
const START = '00:00'

const clock = (seconds) => [seconds / 60, seconds % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':')

export default function Occlusion() {
  const wrap = useRef(null)
  const stage = useRef(null)
  const poster = useRef(null)
  const inPhone = useRef(null)

  useStage(wrap, ({ p, still }) => {
    const time = clock(Math.round(END * (still ? 1 : span(p, 0.04, 0.92))))
    for (const el of [poster.current, inPhone.current]) if (el.textContent !== time) el.textContent = time
    stage.current.style.setProperty('--enter', ease(span(p, 0, 0.36)))
    stage.current.style.setProperty('--roll', ease(span(p, 0.36, 0.92)))
  })

  return (
    <section className="lp-occlusion" data-tone="page" aria-labelledby="oclusao-titulo" ref={wrap}>
      <div className="lp-occlusion-stage" ref={stage}>
        <div className="lp-wrap">
          <div className="lp-occlusion-text">
            <span className="lp-occlusion-clock figure" aria-hidden="true" ref={poster}>
              {START}
            </span>
            <h2 id="oclusao-titulo">
              <span>Suspeita de oclusão?</span> <span>O protocolo abre com um toque.</span>
            </h2>
            <p>O cronômetro começa na hora, os passos vêm em letra grande e a conduta fica registrada na ficha, com região, ponto e lote.</p>
          </div>
          <div className="lp-screen phone lp-occlusion-phone">
            <div className="lp-occlusion-roll">
              <Screen name="oclusao" width={640} height={1280} alt="Protocolo de oclusão vascular no celular: cronômetro e passos numerados." />
              {/* A captura parou em 00:00; aqui o cronômetro dela anda junto com o do cartaz. */}
              <span className="figure" aria-hidden="true" ref={inPhone}>
                {START}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
