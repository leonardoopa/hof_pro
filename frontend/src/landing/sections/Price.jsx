import { Check } from 'lucide-react'
import { formatBRL } from '../../finance/money'
import { MONTHLY, YEARLY } from '../sales'
import Subscribe from '../Subscribe'
import './price.css'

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
    <section className="lp-pricing" id="preco" aria-labelledby="preco-titulo">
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
            <Subscribe plan="mensal">Assinar por mês</Subscribe>
            <Subscribe plan="anual" className="btn">
              Assinar por ano
            </Subscribe>
            <p>O pagamento é combinado pelo WhatsApp. Depois dele, você recebe o link para criar sua conta.</p>
          </div>
        </div>
      </div>
    </section>
  )
}
