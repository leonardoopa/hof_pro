import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../auth/AuthContext'
import ErrorList from './ErrorList'
import Modal from './Modal'

/** Nome, título e CRO da profissional. O e-mail é o login: aparece, mas não muda aqui. */
export default function ProfileModal({ onClose, onSaved }) {
  const { user, updateProfile } = useAuth()
  const [form, setForm] = useState({
    full_name: user.full_name,
    professional_title: user.professional_title,
    license_number: user.license_number,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await updateProfile(form)
      onSaved?.()
      onClose()
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  // No corpo da página: quem abre pode estar dentro do trilho ou de outra janela.
  return createPortal(
    <Modal title="Meu perfil" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="muted">Seu nome e o registro no CRO saem nos documentos do paciente e na arte de antes e depois.</p>
        <ErrorList error={error} />
        <label className="field">
          <span>Nome completo</span>
          <input className="input" value={form.full_name} onChange={set('full_name')} required maxLength={150} autoComplete="name" autoFocus />
        </label>
        <div className="form-row">
          <label className="field">
            <span>Título</span>
            <input className="input" value={form.professional_title} onChange={set('professional_title')} maxLength={80} placeholder="Cirurgiã-Dentista" />
          </label>
          <label className="field">
            <span>Registro no CRO</span>
            <input className="input" value={form.license_number} onChange={set('license_number')} maxLength={40} placeholder="CRO-SP 12345" />
          </label>
        </div>
        <label className="field">
          <span>E-mail de acesso</span>
          <input className="input" value={user.email} readOnly />
        </label>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </Modal>,
    document.body,
  )
}
