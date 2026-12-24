import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { askedMonth } from '../components/months'
import { useToast } from '../components/Toast'
import { clinicToday } from '../planning/technique'
import BudgetList from './BudgetList'
import BudgetModal from './BudgetModal'
import { monthSentence } from './month'
import PricesTab from './PricesTab'
import SummaryTab from './SummaryTab'

const TABS = [
  { key: 'orcamentos', label: 'Orçamentos' },
  { key: 'precos', label: 'Preços' },
  { key: 'resumo', label: 'Resumo' },
]

/** Os números do mês. Enquanto um mês novo não chega vale o último que chegou, com `late`. Muda `version`, lê de novo. */
function useSummary(month, version) {
  const [{ months, last }, setLoaded] = useState({ months: {}, last: null })
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let stale = false
    api.finance.summary(month).then(
      (data) => {
        if (stale) return
        setLoaded((prev) => ({ months: { ...prev.months, [month]: data }, last: data }))
        setError(null)
      },
      (e) => !stale && setError(e),
    )
    return () => {
      stale = true
    }
  }, [month, version, attempt])
  const data = months[month] ?? last
  return { data, late: Boolean(data) && data.month !== month, error, retry: () => setAttempt((n) => n + 1) }
}

export default function FinancePage() {
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const [newBudget, setNewBudget] = useState(false)
  const [newPrice, setNewPrice] = useState(false)
  const [version, setVersion] = useState(0) // muda a cada gravação: a lista e a frase do mês são lidas de novo
  const [notify, toastNode] = useToast()
  const tabRefs = useRef({})

  const tab = TABS.find((t) => t.key === params.get('aba'))?.key ?? TABS[0].key
  const current = clinicToday().slice(0, 7)
  const month = tab === 'resumo' ? askedMonth(params.get('mes'), current) : current
  const summary = useSummary(month, version)

  // O orçamento aberto é o do endereço, ?orcamento=ID: um link de outra tela abre direto, e o voltar do navegador fecha.
  // No estado da navegação vêm os avisos de itens sem preço (do planejamento) ou a altura em que a lista estava.
  const asked = Number(params.get('orcamento'))
  const budgetId = Number.isInteger(asked) && asked > 0 ? asked : null
  const listAt = state?.listAt

  const openBudget = (id) => setParams({ orcamento: id }, { state: { listAt: window.scrollY } })
  const closeBudget = () => {
    setNewBudget(false)
    if (!new URLSearchParams(window.location.search).has('orcamento')) return // já saiu do endereço: segundo toque em Fechar
    if (listAt !== undefined) return navigate(-1) // a lista é a página de trás; ficar com as duas daria um voltar que não faz nada
    const rest = new URLSearchParams(params)
    rest.delete('orcamento')
    setParams(rest, { replace: true, state: null })
  }

  // Abrir da lista é navegar, e o AppLayout pode levar a página ao topo; a tela é a mesma, então ela fica onde estava.
  useEffect(() => {
    if (listAt === undefined) return
    const frame = requestAnimationFrame(() => window.scrollTo(0, listAt))
    return () => cancelAnimationFrame(frame)
  }, [listAt])

  const show = (key) => {
    if (key !== tab) setParams(key === TABS[0].key ? {} : { aba: key })
  }
  const onTabKey = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = TABS[(TABS.findIndex((t) => t.key === tab) + step + TABS.length) % TABS.length].key
    show(next)
    tabRefs.current[next]?.focus()
  }

  let lead = 'Carregando…'
  if (tab === 'resumo') lead = 'O recebido já vem sem os estornos. O que falta soma todos os orçamentos aprovados, de qualquer mês.'
  else if (summary.data && !summary.late) lead = monthSentence(summary.data, current)
  else if (summary.error) lead = 'Orçamentos, pagamentos e preços do consultório.'

  return (
    <div className="finance">
      <div className="page-head">
        <div>
          <h1>Financeiro</h1>
          <p className={tab === 'resumo' ? undefined : 'page-says'}>{lead}</p>
        </div>
        {tab === 'orcamentos' && (
          <button type="button" className="btn primary" onClick={() => setNewBudget(true)}>
            <Plus size={17} aria-hidden="true" /> Novo orçamento
          </button>
        )}
        {tab === 'precos' && (
          <button type="button" className="btn primary" onClick={() => setNewPrice(true)}>
            <Plus size={17} aria-hidden="true" /> Novo preço
          </button>
        )}
      </div>

      <div className="tabs" role="tablist" aria-label="Seções do financeiro" onKeyDown={onTabKey}>
        {TABS.map((t) => (
          <button
            key={t.key}
            ref={(el) => {
              tabRefs.current[t.key] = el
            }}
            type="button"
            role="tab"
            id={`fin-tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls={`fin-panel-${t.key}`}
            tabIndex={tab === t.key ? 0 : -1}
            onClick={() => show(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`fin-panel-${tab}`} aria-labelledby={`fin-tab-${tab}`}>
        {tab === 'orcamentos' && <BudgetList refreshKey={version} onOpen={openBudget} />}
        {tab === 'precos' && <PricesTab notify={notify} creating={newPrice} onCreating={setNewPrice} />}
        {tab === 'resumo' && <SummaryTab month={month} current={current} to={(m) => (m === current ? '?aba=resumo' : `?aba=resumo&mes=${m}`)} summary={summary} />}
      </div>

      {(budgetId || newBudget) && (
        <BudgetModal
          key={budgetId ?? 'novo'}
          budgetId={budgetId}
          initialWarnings={state?.warnings}
          onClose={closeBudget}
          onChanged={() => setVersion((n) => n + 1)}
          notify={notify}
        />
      )}
      {toastNode}
    </div>
  )
}
