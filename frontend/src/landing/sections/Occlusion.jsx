import { useRef } from 'react'
import { ease, span } from '../stage/timeline'
import { useStage } from '../stage/useStage'
import Screen from './Screen'
import './occlusion.css'

const END = 200 // segundos: o cronômetro para em 03:20
const START = '00:00'

// Alturas da captura (fração) em que a borda de cima do aparelho cai entre duas linhas. A rolagem termina numa delas.
const STOPS = [0, 0.094, 0.1445, 0.2, 0.344, 0.422, 0.495, 0.545, 0.572, 0.602, 0.652, 0.727]
const LAST = 0.98 // daqui para baixo a captura corta uma linha ao meio

const clock = (seconds) => [seconds / 60, seconds % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':')

export default function Occlusion() {
  const wrap = useRef(null)
  const stage = useRef(null)
  const poster = useRef(null)
  const inPhone = useRef(null)
  const phone = useRef(null)

  useStage(wrap, ({ p, still }) => {
    const { clientWidth, clientHeight } = phone.current
    const wanted = LAST - clientHeight / (clientWidth * 2)
    const stop = STOPS.find((y) => y >= wanted) ?? STOPS.at(-1)
    const parked = still || matchMedia('(max-height: 480px)').matches // sem palco preso: occlusion.css
    const time = clock(Math.round(END * (parked ? 1 : span(p, 0.04, 0.92))))
    for (const el of [poster.current, inPhone.current]) if (el.textContent !== time) el.textContent = time
    stage.current.style.setProperty('--enter', ease(span(p, 0, 0.36)))
    stage.current.style.setProperty('--roll', `${-100 * stop * ease(span(p, 0.52, 0.92))}%`)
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
          <div className="lp-screen phone lp-occlusion-phone" ref={phone}>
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
