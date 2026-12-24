import { Check, Layers, Plus, Search, Trash2, TriangleAlert, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/client'
import ConfirmModal from '../components/ConfirmModal'
import ErrorList from '../components/ErrorList'
import Modal from '../components/Modal'
import Skeleton from '../components/Skeleton'
import { REGIONS, TREATMENTS } from '../planning/regions'
import { ddmmyyyy } from '../today/dates'
import { centsToInput, formatBRL, formatQty, lineTotalCents, parseBRL, parseQty } from './money'
import { applyThird, suggestThirds, undoThird } from './tercos'

export const STATUS_LABEL = { rascunho: 'Rascunho', aprovado: 'Aprovado', recusado: 'Recusado', cancelado: 'Cancelado' }
export const METHOD_LABEL = { pix: 'Pix', dinheiro: 'Dinheiro', debito: 'Débito', credito: 'Crédito', boleto: 'Boleto', outro: 'Outro' }

const fmtDateTime = (value) => new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
// Dia local em AAAA-MM-DD (toISOString daria o dia seguinte à noite no Brasil).
const localDay = () => new Date().toLocaleDateString('sv-SE')

const STATUS_TONE = { rascunho: '', aprovado: 'ok', recusado: 'danger', cancelado: 'canceled' }
export function StatusChip({ status }) {
  return <span className={`chip ${STATUS_TONE[status] ?? ''}`.trim()}>{STATUS_LABEL[status] ?? status}</span>
}

// ---- itens do orçamento ----
let rowSeq = 0
// treatment/region/group: origem da linha (do plano ou de terço completo); a linha manual fica com eles vazios.
const blankRow = () => ({ key: ++rowSeq, id: null, description: '', quantity: '1', unit: '', price: '', treatment: '', region: '', group: '' })
const rowOf = (item) => ({
  key: ++rowSeq,
  id: item.id,
  description: item.description,
  quantity: formatQty(item.quantity),
  unit: item.unit,
  price: centsToInput(item.unit_price_cents),
  treatment: item.treatment ?? '',
  region: item.region ?? '',
  group: item.group ?? '',
})
const snapshot = (rows, discount, notes) =>
  JSON.stringify([rows.map((r) => [r.id, r.description, r.quantity, r.unit, r.price, r.treatment, r.region, r.group]), discount, notes])
const treatmentLabel = (key) => TREATMENTS.find((t) => t.key === key)?.label ?? key

const lineOf = (row) => {
  const qty = parseQty(row.quantity)
  const price = parseBRL(row.price)
  return qty > 0 && price !== null ? lineTotalCents(qty, price) : null
}

/** Valida as linhas e monta o corpo da API. `bad` marca os campos com problema (key -> campos). */
function buildItems(rows) {
  const errors = []
  const bad = {}
  const items = []
  rows.forEach((row, n) => {
    const marks = new Set()
    const description = row.description.trim()
    const quantity = parseQty(row.quantity)
    const price = parseBRL(row.price)
    if (!description) {
      marks.add('description')
      errors.push(`Item ${n + 1}: informe a descrição.`)
    }
    if (!(quantity > 0)) {
      marks.add('quantity')
      errors.push(`Item ${n + 1}: quantidade inválida (número maior que zero, com até 2 casas).`)
    }
    if (price === null) {
      marks.add('price')
      errors.push(`Item ${n + 1}: preço inválido (ex.: 1.234,56).`)
    }
    if (marks.size) bad[row.key] = marks
    else
      items.push({
        ...(row.id ? { id: row.id } : {}),
        description,
        quantity,
        unit: row.unit.trim(),
        unit_price_cents: price,
        treatment: row.treatment ?? '',
        region: row.region ?? '',
        group: row.group ?? '',
      })
  })
  return { items, errors, bad }
}

function ItemsEditor({ rows, setRows, bad }) {
  const change = (key, field) => (e) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, [field]: e.target.value } : r)))
  const cls = (row, field) => `input ${bad[row.key]?.has(field) ? 'invalid' : ''}`.trim()
  return (
    <div className="fin-items" role="group" aria-label="Itens do orçamento">
      <div className="fin-items-head" aria-hidden="true">
        <span>Descrição</span>
        <span>Qtd.</span>
        <span>Un.</span>
        <span>Preço (R$)</span>
        <span className="num">Total</span>
      </div>
      {rows.map((row, n) => {
        const zero = parseBRL(row.price) === 0
        const line = lineOf(row)
        return (
          <div key={row.key} className={`fin-item${zero ? ' zero' : ''}`}>
            <input className={cls(row, 'description')} value={row.description} onChange={change(row.key, 'description')} maxLength={200} placeholder="Descrição" aria-label={`Descrição do item ${n + 1}`} />
            <input className={cls(row, 'quantity')} value={row.quantity} onChange={change(row.key, 'quantity')} inputMode="decimal" autoComplete="off" placeholder="Qtd." aria-label={`Quantidade do item ${n + 1}`} />
            <input className="input" value={row.unit} onChange={change(row.key, 'unit')} maxLength={8} placeholder="Un." aria-label={`Unidade do item ${n + 1}`} />
            {/* no celular não há cabeçalho de coluna: a linha se lê "4 U a R$ 45,00" */}
            <span className="fin-item-at" aria-hidden="true">
              a R$
            </span>
            <input className={cls(row, 'price')} value={row.price} onChange={change(row.key, 'price')} inputMode="decimal" autoComplete="off" placeholder="0,00" aria-label={`Preço unitário do item ${n + 1} em reais`} />
            <output className="figure">{line === null ? '' : formatBRL(line)}</output>
            <button type="button" className="icon-btn plain" onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))} disabled={rows.length === 1} aria-label={`Remover item ${n + 1}`} title="Remover item">
              <Trash2 size={17} aria-hidden="true" />
            </button>
            {zero && (
              <span className="fin-zero-tag">
                <TriangleAlert size={15} aria-hidden="true" /> Valor zero: confira o preço deste item
              </span>
            )}
          </div>
        )
      })}
      <button type="button" className="btn small fin-add" onClick={() => setRows((prev) => [...prev, blankRow()])} disabled={rows.length >= 100}>
        <Plus size={16} aria-hidden="true" /> Adicionar item
      </button>
    </div>
  )
}

/**
 * Sugestão de trocar as linhas por unidade de um terço pela linha de terço completo (rascunho). Depois da troca, o
 * aviso vira a confirmação com Desfazer, que volta as linhas de antes.
 */
function ThirdNotices({ suggestions, done, onSwap, onUndo, disabled }) {
  if (!suggestions.length && !done) return null
  return (
    <div className="fin-thirds" role="group" aria-label="Terço completo">
      {done && (
        <div className="fin-third done" role="status">
          <Check size={16} aria-hidden="true" />
          <p>
            {done.count} linhas trocadas por <strong>"{done.label}"</strong>.
          </p>
          <button type="button" className="btn small" onClick={onUndo} disabled={disabled}>
            <Undo2 size={14} aria-hidden="true" /> Desfazer
          </button>
        </div>
      )}
      {suggestions.map((s) => {
        const textId = `fin-third-${s.treatment}-${s.group}`
        return (
          <div key={textId} className="fin-third">
            <Layers size={16} aria-hidden="true" />
            <p id={textId}>
              Trocar por <strong>"{`${treatmentLabel(s.treatment)} — ${s.label}`}"</strong>: <span className="fin-money">{formatBRL(s.priceCents)}</span> (no lugar de{' '}
              <span className="fin-money">{formatBRL(s.replacedCents)}</span>)
            </p>
            <button type="button" className="btn small" onClick={() => onSwap(s)} disabled={disabled} aria-describedby={textId}>
              Trocar
            </button>
          </div>
        )
      })}
    </div>
  )
}

function ItemsView({ items }) {
  return (
    <table className="table stack fin-view" aria-label="Itens do orçamento">
      <thead>
        <tr>
          <th scope="col">Descrição</th>
          <th scope="col" className="num">
            Quantidade
          </th>
          <th scope="col" className="num">
            Preço
          </th>
          <th scope="col" className="num">
            Total
          </th>
        </tr>
      </thead>
      <tbody>
        {items.map((i) => (
          <tr key={i.id}>
            <th scope="row">{i.description}</th>
            <td className="num">
              {formatQty(i.quantity)} {i.unit}
            </td>
            <td className="num" data-label="a">
              {formatBRL(i.unit_price_cents)}
            </td>
            <td className="num main-value">{formatBRL(i.total_cents)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** A conta do orçamento. A linha que manda (`due`) é o total enquanto não há aprovação; depois, quanto falta receber. */
function Totals({ budget, subtotal, total, children }) {
  const approved = budget?.status === 'aprovado'
  const owed = approved && budget.balance_cents > 0
  return (
    <dl className="fin-sum">
      {children && (
        <div>
          <dt>Subtotal</dt>
          <dd className="figure">{formatBRL(subtotal)}</dd>
        </div>
      )}
      {children && (
        <div>
          <dt>Desconto</dt>
          <dd className="figure">{children}</dd>
        </div>
      )}
      <div className={approved ? undefined : 'due'}>
        <dt>Total</dt>
        <dd className="figure">{formatBRL(total)}</dd>
      </div>
      {approved && (
        <div className={owed ? undefined : 'due paid'}>
          <dt>{owed ? 'Pago' : 'Quitado'}</dt>
          <dd className="figure">{formatBRL(budget.paid_cents)}</dd>
        </div>
      )}
      {owed && (
        <div className="due">
          <dt>Falta receber</dt>
          <dd className="figure">{formatBRL(budget.balance_cents)}</dd>
        </div>
      )}
    </dl>
  )
}

// ---- paciente (orçamento manual) ----
function PatientPicker({ value, onPick }) {
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let stale = false
    const timer = setTimeout(
      () =>
        api.patients
          .list(query.trim())
          .then((r) => {
            if (!stale) {
              setRows(r)
              setError(null)
            }
          })
          .catch((e) => !stale && setError(e)),
      query ? 250 : 0,
    )
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query])

  return (
    <div className="field">
      <span>Paciente</span>
      <label className="search fin-search">
        <Search size={17} aria-hidden="true" />
        <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome, telefone, e-mail ou CPF" aria-label="Buscar paciente" autoFocus />
      </label>
      <ErrorList error={error} />
      <div className="fin-patients" role="group" aria-label="Pacientes">
        {rows === null && !error && <p className="muted">Carregando…</p>}
        {rows?.length === 0 && <p className="muted">Nenhum paciente encontrado.</p>}
        {rows?.map((p) => {
          const hidden = Boolean(p.anonymized_at)
          return (
            <button key={p.id} type="button" className="fin-patient" aria-pressed={value?.id === p.id} disabled={hidden} onClick={() => onPick(p)}>
              <strong className={hidden ? 'fin-hidden' : undefined}>{hidden ? 'Dados ocultos' : p.full_name}</strong>
              {!hidden && p.phone && <span>{p.phone}</span>}
              {value?.id === p.id && <Check size={17} aria-label="Selecionado" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ---- pagamentos ----
function ReverseModal({ payment, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)

  async function submit(e) {
    e.preventDefault()
    if (sending.current) return
    if (!reason.trim()) return setError({ messages: ['Informe o motivo do estorno.'] })
    sending.current = true
    setBusy(true)
    setError(null)
    try {
      await api.finance.reversePayment(payment.id, reason.trim())
      await onDone()
    } catch (err) {
      setError(err)
      sending.current = false
      setBusy(false)
    }
  }

  return (
    <Modal title="Estornar pagamento" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="fin-note">
          Estorno de <strong>{formatBRL(payment.amount_cents)}</strong> ({METHOD_LABEL[payment.method] ?? payment.method}, {ddmmyyyy(payment.paid_at)}). Será lançado um valor negativo e o pagamento original continua no histórico.{' '}
          <strong>Esta ação não pode ser desfeita.</strong>
        </p>
        <ErrorList error={error} />
        <label className="field">
          <span>Motivo do estorno</span>
          <textarea className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={3} autoFocus />
        </label>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Voltar
          </button>
          <button className="btn danger" disabled={busy}>
            {busy ? 'Estornando…' : 'Estornar pagamento'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function PaymentsSection({ budget, reload, onReverse, notify }) {
  const approved = budget.status === 'aprovado'
  const balance = budget.balance_cents
  const [amount, setAmount] = useState(balance > 0 ? centsToInput(balance) : '')
  const [method, setMethod] = useState('pix')
  const [date, setDate] = useState(localDay)
  const [note, setNote] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)

  // Depois de um pagamento, o valor sugerido passa a ser o novo saldo.
  useEffect(() => setAmount(balance > 0 ? centsToInput(balance) : ''), [balance])

  async function submit(e) {
    e.preventDefault()
    if (sending.current) return // clique duplo não lança dois pagamentos
    const cents = parseBRL(amount)
    if (cents === null || cents <= 0) return setError({ messages: ['Informe um valor maior que zero (ex.: 150,00).'] })
    if (cents > balance) return setError({ messages: [`O valor passa do saldo do orçamento (${formatBRL(balance)}).`] })
    if (!date || date > localDay()) return setError({ messages: ['Informe a data do pagamento (não pode ser no futuro).'] })
    sending.current = true
    setBusy(true)
    setError(null)
    try {
      await api.finance.addPayment(budget.id, {
        amount_cents: cents,
        method,
        paid_at: date === localDay() ? null : `${date}T12:00:00`, // hoje = agora, no servidor
        notes: note.trim(),
      })
      setNote('')
      notify('Pagamento registrado.')
    } catch (err) {
      setError(err)
      sending.current = false
      setBusy(false)
      return
    }
    try {
      await reload()
    } catch {
      // O pagamento já gravou: o erro aqui é só da recarga, e não pode levar a tentar pagar de novo.
      setError({ messages: ['O pagamento foi registrado, mas não foi possível atualizar a tela. Feche e abra o orçamento para ver o saldo.'] })
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  return (
    <section className="fin-section" aria-label="Pagamentos">
      <h3>Pagamentos</h3>
      {budget.payments.length > 0 && (
        <ul className="fin-payments">
          {budget.payments.map((p) => {
            const isReversal = p.amount_cents < 0
            return (
              <li key={p.id} className={`${isReversal ? 'is-back' : ''} ${p.reversed ? 'is-off' : ''}`.trim() || undefined}>
                <span className="figure">{formatBRL(p.amount_cents)}</span>
                <div>
                  <span>{METHOD_LABEL[p.method] ?? p.method}</span>
                  <span className="muted">{fmtDateTime(p.paid_at)}</span>
                  {p.notes && <span className="muted">{isReversal ? `Motivo do estorno: ${p.notes}` : p.notes}</span>}
                </div>
                {isReversal && <span className="chip canceled">Estorno</span>}
                {p.reversed && <span className="chip canceled">Estornado</span>}
                {!isReversal && !p.reversed && (
                  <button type="button" className="btn small danger" onClick={() => onReverse(p)}>
                    Estornar
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {budget.payments.length === 0 && budget.status !== 'rascunho' && <p className="muted">{approved ? 'Nenhum pagamento registrado.' : 'Nenhum pagamento.'}</p>}
      {approved && balance <= 0 && budget.total_cents > 0 && <p className="muted">Orçamento quitado: não há saldo a receber.</p>}
      {budget.status === 'rascunho' && <p className="muted">Os pagamentos ficam disponíveis depois que o orçamento for aprovado.</p>}

      {approved && balance > 0 && (
        <form className="fin-pay" onSubmit={submit}>
          <h4>Registrar pagamento</h4>
          <ErrorList error={error} />
          <label className="field">
            <span>Forma de pagamento</span>
            <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
              {Object.entries(METHOD_LABEL).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Valor (R$)</span>
            <input className="input" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" autoComplete="off" placeholder="0,00" />
          </label>
          <label className="field">
            <span>Data</span>
            <input className="input" type="date" value={date} max={localDay()} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field fin-pay-note">
            <span>Observação (opcional)</span>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </label>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Registrando…' : 'Registrar pagamento'}
          </button>
        </form>
      )}
    </section>
  )
}

// ---- modal ----
/**
 * Abre um orçamento (budgetId) ou, sem id, o formulário de um novo orçamento manual. Rascunho edita as linhas;
 * depois de aprovado só recebe pagamentos (e estornos). `onChanged` avisa a lista para recarregar.
 */
export default function BudgetModal({ budgetId = null, initialWarnings = [], onClose, onChanged, notify }) {
  const [id, setId] = useState(budgetId)
  const [budget, setBudget] = useState(null)
  const [patient, setPatient] = useState(null)
  const [rows, setRows] = useState(() => (budgetId ? [] : [blankRow()]))
  const [discount, setDiscount] = useState('')
  const [notes, setNotes] = useState('')
  const [baseline, setBaseline] = useState(() => snapshot([blankRow()], '', ''))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const [ask, setAsk] = useState(null)
  const [reversing, setReversing] = useState(null)
  const [loading, setLoading] = useState(Boolean(budgetId))
  const [prices, setPrices] = useState([])
  const [swaps, setSwaps] = useState([]) // pilha de trocas por terço completo: { label, count, previousRows }
  const busyRef = useRef(false)

  const apply = useCallback((b) => {
    const next = b.items.map(rowOf)
    const disc = b.discount_cents ? centsToInput(b.discount_cents) : ''
    setBudget(b)
    setRows(next)
    setDiscount(disc)
    setNotes(b.notes)
    setBaseline(snapshot(next, disc, b.notes))
  }, [])

  useEffect(() => {
    if (!budgetId) return
    let stale = false
    api.finance
      .budget(budgetId)
      .then((b) => !stale && (apply(b), setError(null)))
      .catch((e) => !stale && setError(e))
      .finally(() => !stale && setLoading(false))
    return () => {
      stale = true
    }
  }, [budgetId, apply])

  const isNew = !id
  const draft = budget?.status === 'rascunho'
  const editable = isNew || draft

  // Preços de terço completo para a sugestão. Sem eles (erro de rede), o rascunho só fica sem sugestão.
  useEffect(() => {
    if (!draft) return undefined
    let stale = false
    api.finance
      .priceItems()
      .then((list) => !stale && setPrices(list))
      .catch(() => {})
    return () => {
      stale = true
    }
  }, [draft])

  const suggestions = useMemo(() => (draft ? suggestThirds(rows, prices, REGIONS) : []), [draft, rows, prices])

  // Editar as linhas depois da troca fecha o Desfazer: voltar às linhas de antes apagaria a edição.
  const editRows = useCallback((update) => {
    setSwaps([])
    setRows(update)
  }, [])

  function swapThird(suggestion) {
    const name = treatmentLabel(suggestion.treatment)
    setSwaps((prev) => [...prev, { label: `${name} — ${suggestion.label}`, count: suggestion.rowKeys.length, previousRows: rows }])
    setRows(applyThird(rows, suggestion, name))
  }

  function undoSwap() {
    const last = swaps.at(-1)
    if (!last) return
    // Se o rascunho foi salvo depois da troca, as linhas trocadas já saíram do orçamento: voltam como linhas novas.
    const live = new Set(budget.items.map((i) => i.id))
    setRows(undoThird(rows, last.previousRows).map((r) => (r.id && !live.has(r.id) ? { ...r, id: null } : r)))
    setSwaps((prev) => prev.slice(0, -1))
  }
  const dirty = editable && (Boolean(patient) || snapshot(rows, discount, notes) !== baseline)
  const { items, errors, bad } = buildItems(rows)

  // Prévia do total no rascunho; o servidor recalcula ao salvar.
  const subtotal = rows.reduce((sum, r) => sum + (lineOf(r) ?? 0), 0)
  const discountCents = discount.trim() === '' ? 0 : parseBRL(discount)
  const total = Math.max(subtotal - (discountCents ?? 0), 0)
  const hasZero = rows.some((r) => parseBRL(r.price) === 0)

  /** Uma ação por vez; erro da API vai para a lista de erros do modal. */
  async function run(action) {
    if (busyRef.current) return undefined
    busyRef.current = true
    setBusy(true)
    setError(null)
    try {
      return await action()
    } catch (err) {
      setError(err)
      return undefined
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  function checkForm() {
    setShowErrors(true)
    const problems = [...errors]
    if (discountCents === null) problems.push('Desconto inválido (ex.: 50,00).')
    else if (discountCents > subtotal) problems.push('O desconto não pode passar do subtotal do orçamento.')
    if (problems.length) {
      setError({ messages: problems })
      return false
    }
    return true
  }

  async function create() {
    if (!patient) return setError({ messages: ['Escolha o paciente do orçamento.'] })
    if (!checkForm()) return
    const b = await run(() =>
      api.finance.createBudget({ patient_id: patient.id, plan_id: null, items, discount_cents: discountCents, notes: notes.trim() }),
    )
    if (!b) return
    setId(b.id)
    apply(b)
    setShowErrors(false)
    onChanged()
    notify('Orçamento criado como rascunho.')
  }

  async function save() {
    if (!checkForm()) return
    const b = await run(() => api.finance.updateBudget(id, { items, discount_cents: discountCents, notes: notes.trim() }))
    if (!b) return
    apply(b)
    setShowErrors(false)
    onChanged()
    notify('Alterações salvas.')
  }

  const changeStatus = (status, done) => async () => {
    const b = await run(() => api.finance.setBudgetStatus(id, status))
    if (!b) return
    apply(b)
    onChanged()
    notify(done)
  }

  const reload = async () => {
    apply(await api.finance.budget(id))
    onChanged()
  }

  const requestClose = () => {
    if (!dirty) return onClose()
    setAsk({ title: 'Descartar alterações?', message: 'Há alterações não salvas neste orçamento. Se fechar agora, elas serão perdidas.', confirmLabel: 'Descartar e fechar', danger: true, onConfirm: onClose })
  }

  const title = isNew ? 'Novo orçamento' : `Orçamento nº ${id}`
  const canCancelApproved = budget?.status === 'aprovado' && budget.paid_cents === 0

  return (
    <>
      <Modal title={title} className="fin-modal" onClose={ask || reversing ? () => {} : requestClose}>
        {loading && <Skeleton rows={4} />}
        {!loading && !budget && !isNew && (
          <>
            <ErrorList error={error} />
            <div className="modal-actions">
              <button type="button" className="btn" onClick={onClose}>
                Fechar
              </button>
            </div>
          </>
        )}

        {(isNew || budget) && (
          <>
            {budget && (
              <div className="fin-head">
                <strong className={budget.patient_hidden ? 'fin-hidden' : undefined}>{budget.patient_name}</strong>
                <StatusChip status={budget.status} />
                <span className="fin-meta">
                  <span>Criado em {ddmmyyyy(budget.created_at)}</span>
                  {budget.approved_at && <span>Aprovado em {ddmmyyyy(budget.approved_at)}</span>}
                </span>
              </div>
            )}

            <ErrorList error={error} />
            {editable && hasZero && initialWarnings.length > 0 && (
              <div className="alert warn" role="status">
                <ul>
                  {initialWarnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
                <span>Preencha o preço nos itens destacados antes de aprovar, ou cadastre-o na aba Preços.</span>
              </div>
            )}

            {isNew && <PatientPicker value={patient} onPick={setPatient} />}

            {draft && <ThirdNotices suggestions={suggestions} done={swaps.at(-1)} onSwap={swapThird} onUndo={undoSwap} disabled={busy} />}

            {editable ? (
              <ItemsEditor rows={rows} setRows={editRows} bad={showErrors ? bad : {}} />
            ) : (
              <ItemsView items={budget.items} />
            )}

            {editable ? (
              <Totals budget={budget} subtotal={subtotal} total={total}>
                <label className="fin-discount">
                  <span>R$</span>
                  <input className={`input${showErrors && discountCents === null ? ' invalid' : ''}`} value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" autoComplete="off" placeholder="0,00" aria-label="Desconto em reais" />
                </label>
              </Totals>
            ) : (
              <Totals budget={budget} subtotal={budget.subtotal_cents} total={budget.total_cents}>
                {budget.discount_cents > 0 && `− ${formatBRL(budget.discount_cents)}`}
              </Totals>
            )}

            {editable ? (
              <label className="field">
                <span>Observações (opcional)</span>
                <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} />
              </label>
            ) : (
              budget.notes && <p className="fin-notes">{budget.notes}</p>
            )}

            {!isNew && (budget.status === 'rascunho' || budget.status === 'aprovado' || budget.payments.length > 0) && <PaymentsSection budget={budget} reload={reload} onReverse={setReversing} notify={notify} />}

            {!isNew && (draft || budget.status === 'aprovado') && (
              <div className="fin-outcome">
                {draft && (
                  <button type="button" className="btn" disabled={busy} onClick={() => setAsk({ title: 'Recusar orçamento?', message: 'O orçamento será marcado como recusado e não poderá ser reaberto nem editado.', confirmLabel: 'Recusar orçamento', onConfirm: changeStatus('recusado', 'Orçamento recusado.') })}>
                    Recusar
                  </button>
                )}
                {draft && (
                  <button type="button" className="btn danger" disabled={busy} onClick={() => setAsk({ title: 'Cancelar orçamento?', message: 'O orçamento será cancelado e não poderá ser reaberto nem editado. Ele continua guardado no histórico.', confirmLabel: 'Cancelar orçamento', danger: true, onConfirm: changeStatus('cancelado', 'Orçamento cancelado.') })}>
                    Cancelar orçamento
                  </button>
                )}
                {!draft && (
                  <button
                    type="button"
                    className="btn danger"
                    disabled={busy || !canCancelApproved}
                    aria-describedby={canCancelApproved ? undefined : 'fin-cancel-why'}
                    onClick={() => setAsk({ title: 'Cancelar orçamento aprovado?', message: 'O orçamento será cancelado e não poderá ser reaberto. Ele continua guardado no histórico.', confirmLabel: 'Cancelar orçamento', danger: true, onConfirm: changeStatus('cancelado', 'Orçamento cancelado.') })}
                  >
                    Cancelar orçamento
                  </button>
                )}
                {!draft && !canCancelApproved && (
                  <p id="fin-cancel-why" className="muted">
                    Há pagamentos lançados: estorne-os antes de cancelar.
                  </p>
                )}
              </div>
            )}

            {/* presa embaixo da janela: fechar, salvar e aprovar ficam à mão mesmo com muitos itens */}
            <div className="fin-actions">
              <button type="button" className="btn" onClick={requestClose}>
                Fechar
              </button>
              {isNew && (
                <button type="button" className="btn primary" disabled={busy} onClick={create}>
                  {busy ? 'Criando…' : 'Criar orçamento'}
                </button>
              )}
              {draft && (
                <>
                  <button type="button" className="btn" disabled={busy || !dirty} onClick={save}>
                    {busy ? 'Salvando…' : 'Salvar alterações'}
                  </button>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={busy || dirty}
                    title={dirty ? 'Salve as alterações antes de aprovar.' : undefined}
                    onClick={() =>
                      setAsk({
                        title: 'Aprovar orçamento?',
                        message: `Total de ${formatBRL(budget.total_cents)}. Depois de aprovado, os itens e o desconto não podem mais ser alterados e o orçamento passa a receber pagamentos.${hasZero ? ' Atenção: há itens com valor zero.' : ''}`,
                        confirmLabel: 'Aprovar orçamento',
                        onConfirm: changeStatus('aprovado', 'Orçamento aprovado.'),
                      })
                    }
                  >
                    Aprovar
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </Modal>
      {ask && <ConfirmModal {...ask} onClose={() => setAsk(null)} />}
      {reversing && (
        <ReverseModal
          payment={reversing}
          onClose={() => setReversing(null)}
          onDone={async () => {
            await reload()
            setReversing(null)
            notify('Pagamento estornado.')
          }}
        />
      )}
    </>
  )
}
