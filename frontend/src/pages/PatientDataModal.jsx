import { CircleAlert } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Modal from '../components/Modal'
import { formatCpf, isValidCpf, maskCpf, onlyDigits } from './cpf'

const CPF_INVALID = 'CPF inválido.'
const CPF_TAKEN = 'Já existe um paciente com este CPF.'

/** Cadastro (sem `patient`; `initial` traz o que já se sabe) e edição dos dados pessoais do paciente. Observações ficam
    fora: não são editadas aqui. */
export default function PatientDataModal({ patient, initial, onClose, onSaved }) {
  const editing = Boolean(patient)
  const known = patient ?? initial
  const [form, setForm] = useState(() => ({
    full_name: known?.full_name ?? '',
    birth_date: known?.birth_date ?? '',
    phone: known?.phone ?? '',
    email: known?.email ?? '',
    cpf: formatCpf(known?.cpf),
  }))
  const [cpfError, setCpfError] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const cpfInput = useRef(null)
  const cpfId = useId()
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  // Vazio vale (paciente sem CPF); preenchido precisa estar completo e conferir.
  const cpfProblem = (value) => (onlyDigits(value) && !isValidCpf(value) ? CPF_INVALID : null)

  function changeCpf(e) {
    const cpf = maskCpf(e.target.value)
    setForm({ ...form, cpf })
    // Depois do primeiro aviso, o erro some assim que o CPF fica certo, sem esperar sair do campo.
    if (cpfError) setCpfError(cpfProblem(cpf))
  }

  async function submit(e) {
    e.preventDefault()
    setError(null)
    const problem = cpfProblem(form.cpf)
    if (problem) {
      setCpfError(problem)
      cpfInput.current?.focus()
      return
    }
    setBusy(true)
    const body = { ...form, birth_date: form.birth_date || null, cpf: onlyDigits(form.cpf) }
    try {
      onSaved(editing ? await api.patients.update(patient.id, body) : await api.patients.create(body))
    } catch (err) {
      const messages = err.messages ?? []
      const cpfMessage = messages.find((m) => m === CPF_TAKEN || m === CPF_INVALID)
      if (cpfMessage) {
        setCpfError(cpfMessage)
        cpfInput.current?.focus()
      }
      const rest = messages.filter((m) => m !== cpfMessage)
      if (rest.length || !cpfMessage) setError(rest.length ? { messages: rest } : err)
      setBusy(false)
    }
  }

  return (
    <Modal title={editing ? 'Editar dados' : 'Novo paciente'} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorList error={error} />
        {!editing && <p className="form-lead">Só o nome é obrigatório.</p>}
        <label className="field">
          <span>Nome completo</span>
          <input className="input" value={form.full_name} onChange={set('full_name')} required minLength={2} maxLength={150} autoFocus />
        </label>
        <div className="form-row">
          {/* div, não label: a mensagem de erro fica fora do nome do campo e é lida pelo aria-describedby */}
          <div className="field">
            <label className="field-label" htmlFor={cpfId}>CPF</label>
            <input
              id={cpfId}
              ref={cpfInput}
              className={`input${cpfError ? ' invalid' : ''}`}
              value={form.cpf}
              onChange={changeCpf}
              onBlur={() => setCpfError(cpfProblem(form.cpf))}
              inputMode="numeric"
              autoComplete="off"
              placeholder="000.000.000-00"
              maxLength={14}
              aria-invalid={cpfError ? 'true' : undefined}
              aria-describedby={cpfError ? `${cpfId}-error` : undefined}
            />
            {cpfError && (
              <small id={`${cpfId}-error`} className="field-error">
                <CircleAlert size={14} aria-hidden="true" />
                {cpfError}
              </small>
            )}
          </div>
          <label className="field">
            <span>Nascimento</span>
            <input className="input" type="date" value={form.birth_date} onChange={set('birth_date')} />
          </label>
        </div>
        <div className="form-row">
          <label className="field">
            <span>Telefone</span>
            <input className="input" type="tel" value={form.phone} onChange={set('phone')} maxLength={30} />
          </label>
          <label className="field">
            <span>E-mail</span>
            <input className="input" type="email" value={form.email} onChange={set('email')} />
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Salvando…' : editing ? 'Salvar' : 'Cadastrar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
