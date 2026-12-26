import { ARE_EXAMPLES, TESTIMONIALS } from '../testimonials'
import './Voices.css'

/** Sem rosto ao lado do nome: a foto da modelo não pode parecer a de quem fala. */
export default function Voices() {
  if (!TESTIMONIALS.length) return null
  return (
    <section className="lp-quotes" data-tone="soft" aria-labelledby="vozes-titulo">
      <div className="lp-wrap">
        <h2 id="vozes-titulo">Quem usa conta</h2>
        {TESTIMONIALS.map(({ quote, name, place }) => (
          <figure key={name}>
            <blockquote>{quote}</blockquote>
            <figcaption>
              <b>{name}</b>
              {place}
            </figcaption>
          </figure>
        ))}
        {ARE_EXAMPLES && <p className="lp-note">Textos de exemplo. Esta seção não aparece na versão publicada.</p>}
      </div>
    </section>
  )
}
