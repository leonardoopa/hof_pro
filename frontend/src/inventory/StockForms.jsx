import { useState } from 'react'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import LotFields, { KINDS } from '../components/LotFields'
import Modal from '../components/Modal'
import { formatAmount, parseAmount } from '../planning/regions'

const NEW_LOT = { number: '', expires_on: '', quantity: '' }

/** Janela com formulário. Se `save` falha, o erro aparece aqui e o que foi digitado continua nos campos. */
function FormWindow({ title, action = 'Salvar', save, onClose, children }) {
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await save()
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorList error={error} />
        {children}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={busy}>
            {action}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function ProductModal({ onClose, onSaved }) {
  const [form, setForm] = useState({ brand: '', name: '', kind: 'preenchedor', unit: 'ml', anvisa_registration: '' })
  const [lot, setLot] = useState(NEW_LOT)
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })
  const setLotField = (field) => (e) => setLot({ ...lot, [field]: e.target.value })
  // Produto e primeiro lote vão juntos: o servidor grava os dois ou nenhum.
  const save = async () => onSaved(await api.inventory.createProduct({ ...form, lot: { ...lot, quantity: parseAmount(lot.quantity) } }))

  return (
    <FormWindow title="Novo produto" save={save} onClose={onClose}>
      <div className="form-row">
        <label className="field">
          <span>Marca</span>
          <input className="input" value={form.brand} onChange={set('brand')} required autoFocus />
        </label>
        <label className="field">
          <span>Nome</span>
          <input className="input" value={form.name} onChange={set('name')} required />
        </label>
      </div>
      <div className="form-row">
        <label className="field">
          <span>Tipo</span>
          <select
            className="input"
            value={form.kind}
            onChange={(e) => setForm({ ...form, kind: e.target.value, unit: KINDS.find((k) => k.key === e.target.value).unit })}
          >
            {KINDS.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Unidade</span>
          <select className="input" value={form.unit} onChange={set('unit')}>
            <option value="ml">ml</option>
            <option value="U">U (unidades)</option>
          </select>
        </label>
      </div>
      <label className="field">
        <span>Registro Anvisa (opcional)</span>
        <input className="input" value={form.anvisa_registration} onChange={set('anvisa_registration')} />
      </label>
      <h3 className="stock-form-part">Primeiro lote</h3>
      <LotFields lot={lot} set={setLotField} unit={form.unit} />
    </FormWindow>
  )
}

export function LotModal({ products, onClose, onSaved }) {
  const [form, setForm] = useState({ product_id: products[0].id, ...NEW_LOT })
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })
  const unit = products.find((p) => p.id === Number(form.product_id))?.unit
  const save = async () => onSaved(await api.inventory.createLot({ ...form, product_id: Number(form.product_id), quantity: parseAmount(form.quantity) }))

  return (
    <FormWindow title="Entrada de lote" action="Registrar entrada" save={save} onClose={onClose}>
      <label className="field">
        <span>Produto</span>
        <select className="input" value={form.product_id} onChange={set('product_id')} required>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.brand} {p.name}
            </option>
          ))}
        </select>
      </label>
      <LotFields lot={form} set={set} unit={unit} />
    </FormWindow>
  )
}

export function AdjustModal({ lot, onClose, onSaved }) {
  const [balance, setBalance] = useState(String(lot.balance).replace('.', ',')) // vírgula, como a pessoa digita
  const [reason, setReason] = useState('')

  async function save() {
    const value = Number(balance.replace(',', '.'))
    if (!balance.trim() || !Number.isFinite(value) || value < 0) throw new Error('Saldo inválido. Digite um número a partir de zero, como 2,5.')
    if (!reason.trim()) throw new Error('Informe o motivo do ajuste.')
    await api.inventory.updateLot(lot.id, { balance: value, reason: reason.trim() })
    onSaved()
  }

  return (
    <FormWindow title={`Ajustar saldo do lote ${lot.number}`} save={save} onClose={onClose}>
      <p>
        {lot.product_label}, com {formatAmount(lot.balance)} de {formatAmount(lot.initial_quantity)} {lot.unit}.
      </p>
      <label className="field">
        <span>Novo saldo ({lot.unit})</span>
        <input className="input" inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} required autoFocus />
      </label>
      <label className="field">
        <span>Motivo do ajuste (obrigatório)</span>
        <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: descarte por validade" required />
      </label>
    </FormWindow>
  )
}
