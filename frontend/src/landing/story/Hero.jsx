import { Link } from 'react-router-dom'
import './hero.css'

/** A abertura: o título repartido pelos dois lados do rosto e a única ação da história. */
export default function Hero() {
  return (
    <section className="lp-scene lp-hero" data-scene="inicio" aria-labelledby="cena-inicio">
      <h1 id="cena-inicio">
        <span>O prontuário da harmonização</span> <span>começa no rosto.</span>
      </h1>
      <p>Marque o ponto uma vez. Ele vira baixa no estoque, termo para assinar, orçamento e data de retorno.</p>
      <div className="lp-act">
        <Link to="/cadastro" className="btn primary">
          Criar conta
        </Link>
        <span>Grátis na fase de testes. Para cirurgiões-dentistas.</span>
      </div>
    </section>
  )
}
