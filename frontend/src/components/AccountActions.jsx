import { LogOut, Moon, Sun, UserPen } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../auth/AuthContext'
import { useTheme } from '../theme'
import ProfileModal from './ProfileModal'
import { useToast } from './Toast'

/** Perfil, tema e saída, no rodapé do trilho e na folha "Mais" do celular. */
export default function AccountActions() {
  const { logout } = useAuth()
  const { theme, toggle } = useTheme()
  const [editing, setEditing] = useState(false)
  const [toast, toastNode] = useToast()
  const dark = theme === 'dark'
  return (
    <div className="account-actions">
      <button type="button" className="icon-btn" onClick={() => setEditing(true)} aria-label="Meu perfil" title="Meu perfil">
        <UserPen size={18} />
      </button>
      <button type="button" className="icon-btn" onClick={toggle} aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'} title={dark ? 'Tema claro' : 'Tema escuro'}>
        {dark ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      <button type="button" className="icon-btn" onClick={logout} aria-label="Sair" title="Sair">
        <LogOut size={18} />
      </button>
      {editing && <ProfileModal onClose={() => setEditing(false)} onSaved={() => toast('Perfil salvo')} />}
      {createPortal(toastNode, document.body)}
    </div>
  )
}
