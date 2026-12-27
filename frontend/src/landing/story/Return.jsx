import { useRef } from 'react'
import { useMedia } from '../../components/useMedia'
import { rowsOf } from '../journey'
import { ease, span } from '../stage/timeline'
import { useFrame } from './frames'
import Scene from './Scene'
import './return.css'

const YEAR = 365
const DAY = 86_400_000

const plus = (date, days) => {
  const then = new Date(date)
  then.setDate(then.getDate() + days)
  return then
}
const dayOf = (date) => date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
const longDate = (date) => date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })

/** Os meses de `today` a um ano depois: nome curto, onde começa e quanto ocupa, em fração do ano. */
function monthsOf(today) {
  const at = (date) => Math.min(1, Math.max(0, Math.round((date - today) / DAY) / YEAR))
  return Array.from({ length: 13 }, (_, i) => {
    const first = new Date(today.getFullYear(), today.getMonth() + i, 1)
    const from = at(first)
    const to = at(new Date(first.getFullYear(), first.getMonth() + 1, 1))
    return { key: i, name: first.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), from, wide: to - from }
  })
}

/** Os dias correm de hoje até o retorno mais próximo, com a régua do ano embaixo. */
function Days({ next, dates }) {
  const [day, year, ruler] = [useRef(null), useRef(null), useRef(null)]
  const today = plus(next.back, -next.days)
  useFrame(({ scenes }) => {
    const gone = Math.round(next.days * ease(span(scenes.retorno.t, 0.32, 0.6)))
    const now = plus(today, gone)
    const text = dayOf(now)
    if (day.current.textContent !== text) day.current.textContent = text
    const small = `de ${now.getFullYear()}`
    if (year.current.textContent !== small) year.current.textContent = small
    ruler.current.style.setProperty('--gone', (gone / YEAR).toFixed(4))
  })
  return (
    <>
      <p className="lp-next">
        <span className="sr-only">
          {next.label}: {longDate(next.back)}
        </span>
        <b className="figure" ref={day} aria-hidden="true" />
        <b className="figure" ref={year} aria-hidden="true" />
        <span aria-hidden="true">
          <i style={{ background: `var(--t-${next.key})` }} />
          {next.label}
        </span>
      </p>
      <div className="lp-ruler" ref={ruler} aria-hidden="true">
        <small>hoje</small>
        {monthsOf(today).map((m) => (
          <span key={m.key} style={{ left: `${m.from * 100}%`, width: `${m.wide * 100}%` }}>
            {m.wide > 0.05 && m.name}
          </span>
        ))}
        {dates.map((j) => (
          <i key={j.key} style={{ left: `${(j.days / YEAR) * 100}%`, background: `var(--t-${j.key})` }} />
        ))}
        <b />
      </div>
    </>
  )
}

export default function Return({ journey }) {
  const short = useMedia('(max-width: 900px) and (max-height: 760px)')
  const dates = [...journey].sort((a, b) => a.back - b.back)
  const { shown, more } = rowsOf(dates.slice(1), short ? 2 : 3)
  return (
    <Scene
      id="retorno"
      className="lp-return"
      empty={!journey.length}
      title="E o retorno já tem data."
      text="Você define o prazo de cada produto. Quando chega a hora, a mensagem abre pronta no seu WhatsApp, e quem envia é você."
    >
      <Days next={dates[0]} dates={dates} />
      {shown.length > 0 && (
        <ul>
          {shown.map((j) => (
            <li key={j.key}>
              <i style={{ background: `var(--t-${j.key})` }} />
              <span>{j.label}</span>
              <b className="figure">{longDate(j.back)}</b>
            </li>
          ))}
          {more > 0 && <li className="more">e mais {more} retornos</li>}
        </ul>
      )}
      <figure>
        <blockquote>Olá, Clara! Tudo bem? Quando puder, podemos marcar uma avaliação de retorno. Me diga o melhor dia e horário para você.</blockquote>
        <figcaption>Pronta para você enviar.</figcaption>
      </figure>
    </Scene>
  )
}
