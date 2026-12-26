import { Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatBRL } from '../../finance/money'
import './Price.css'

const MONTHLY = 3990
const YEARLY = 39999
const [CURRENCY, AMOUNT] = formatBRL(MONTHLY).split(' ')

const INCLUDED = [
  'Pacientes, anamnese e termos assinados na tela',
  'Planejamento no rosto, com 20 regiões',
  'Estoque com lote, validade e rastreio',
  'Fotos de evolução e arte de antes e depois',
  'Agenda, retornos e confirmação pelo WhatsApp',
  'Orçamentos, pagamentos e relatórios',
]

export default function Price() {
  return (
    <section className="lp-pricing" id="preco" data-tone="page" aria-labelledby="preco-titulo">
      <div className="lp-wrap">
        <h2 id="preco-titulo">Um plano, com tudo dentro.</h2>
        <p className="lp-pricing-month">
          <b>
            <small>{CURRENCY}</small> {AMOUNT}
          </b>{' '}
          <span>por mês</span>
        </p>
        <div className="lp-pricing-rest">
          <p className="lp-pricing-year">
            <b>{formatBRL(YEARLY)} por ano</b>
            <span>São {formatBRL(MONTHLY * 12 - YEARLY)} a menos que doze meses avulsos.</span>
          </p>
          <ul>
            {INCLUDED.map((item) => (
              <li key={item}>
                <Check size={18} aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
          <div className="lp-act">
            <Link to="/cadastro" className="btn primary">
              Criar conta
            </Link>
            <span>Na fase de testes, você usa sem pagar.</span>
          </div>
        </div>
      </div>
    </section>
  )
}
