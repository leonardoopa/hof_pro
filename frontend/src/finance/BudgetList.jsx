import { Check, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Skeleton from '../components/Skeleton'
import { ddmmyyyy } from '../today/dates'
import { StatusChip } from './BudgetModal'
import { formatBRL } from './money'
import { owedOf } from './month'

const STATUS_FILTERS = [
  { key: '', label: 'Todos' },
  { key: 'rascunho', label: 'Rascunhos' },
  { key: 'aprovado', label: 'Aprovados' },
  { key: 'recusado', label: 'Recusados' },
  { key: 'cancelado', label: 'Cancelados' },
]
const LIST_LIMIT = 200

/** À direita da linha: quanto falta pagar, ou "Quitado". O que não foi aprovado não tem o que cobrar. */
function Owed({ budget }) {
  const owed = owedOf(budget)
  if (!owed) return null
  if (owed.paid) {
    return (
      <span className="budget-owed paid">
        <Check size={16} strokeWidth={2.2} aria-hidden="true" /> Quitado
      </span>
    )
  }
  return (
    <span className="budget-owed">
      Faltam <span className="figure">{formatBRL(owed.cents)}</span>
    </span>
  )
}

function BudgetRow({ budget: b, onOpen }) {
  return (
    <li className="budget-row">
      <strong className={b.patient_hidden ? 'fin-hidden' : undefined}>{b.patient_name}</strong>
      <span className="fin-meta">
        <span>Nº {b.id}</span>
        <span>{ddmmyyyy(b.created_at)}</span>
        <span>Total de {formatBRL(b.total_cents)}</span>
      </span>
      <StatusChip status={b.status} />
      <Owed budget={b} />
      {/* o botão cobre a linha inteira */}
      <button type="button" aria-label={`Abrir orçamento nº ${b.id}`} onClick={() => onOpen(b.id)} />
    </li>
  )
}

export default function BudgetList({ onOpen, refreshKey }) {
  const [status, setStatus] = useState('')
  const [budgets, setBudgets] = useState(null)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false // troca rápida de filtro: ignora a resposta antiga
    api.finance
      .budgets({ status, limit: LIST_LIMIT })
      .then((rows) => {
        if (stale) return
        setBudgets(rows)
        setError(null)
      })
      .catch((e) => {
        if (stale) return
        setBudgets(null)
        setError(e)
      })
    return () => {
      stale = true
    }
  }, [status, refreshKey, attempt])

  const filter = (key) => {
    if (key === status) return
    setBudgets(null) // a lista do filtro anterior não pode passar por resultado do novo
    setStatus(key)
  }

  if (budgets?.length === 0 && !status) {
    return (
      <div className="empty-state">
        <Wallet size={26} aria-hidden="true" />
        <h2>Nenhum orçamento ainda</h2>
        <p>O orçamento sai pronto do plano: na ficha do paciente, abra Planejamento e use "Gerar orçamento". Para um valor avulso, use "Novo orçamento".</p>
        <Link className="btn" to="/pacientes">
          Ver pacientes
        </Link>
      </div>
    )
  }

  return (
    <>
      <div className="filters scroll" role="group" aria-label="Filtrar por situação">
        {STATUS_FILTERS.map((f) => (
          <button key={f.key} type="button" className="filter" aria-pressed={status === f.key} onClick={() => filter(f.key)}>
            {f.label}
          </button>
        ))}
      </div>
      <ErrorList error={error} />
      {error && !budgets && (
        <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
          Tentar de novo
        </button>
      )}
      {!budgets && !error && <Skeleton rows={6} />}

      {budgets?.length === 0 && (
        <div className="empty">
          <p>Nenhum orçamento nesta situação.</p>
          <button type="button" className="btn" onClick={() => filter('')}>
            Ver todos
          </button>
        </div>
      )}
      {budgets?.length > 0 && (
        <ul className="budget-list" aria-label="Orçamentos">
          {budgets.map((b) => (
            <BudgetRow key={b.id} budget={b} onOpen={onOpen} />
          ))}
        </ul>
      )}
      {budgets?.length >= LIST_LIMIT && <p className="fin-note">Mostrando os {LIST_LIMIT} orçamentos mais recentes.</p>}
    </>
  )
}
