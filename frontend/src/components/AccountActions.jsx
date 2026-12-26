import { LogOut, Moon, Sun, UserPen } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../auth/AuthContext'
import { useTheme } from '../theme'
import ProfileModal from './ProfileModal'
import { useToast } from './Toast'

/** Um botão da conta: só o ícone no trilho, ícone e nome (`named`) na folha do celular. */
function Action({ icon: Icon, name, named, onClick }) {
  if (named) {
    return (
      <button type="button" onClick={onClick}>
        <Icon size={20} strokeWidth={1.75} aria-hidden="true" /> {name}
      </button>
    )
  }
  return (
    <button type="button" className="icon-btn" onClick={onClick} aria-label={name} title={name}>
      <Icon size={18} aria-hidden="true" />
    </button>
  )
}

/** Perfil, tema e saída, no rodapé do trilho e, com nome escrito (`named`), na folha "Mais" do celular. */
export default function AccountActions({ named = false }) {
  const { logout } = useAuth()
  const { theme, toggle } = useTheme()
  const [editing, setEditing] = useState(false)
  const [toast, toastNode] = useToast()
  const dark = theme === 'dark'
  return (
    <div className={`account-actions ${named ? 'nav' : ''}`.trim()}>
      <Action named={named} icon={UserPen} name="Meu perfil" onClick={() => setEditing(true)} />
      <Action named={named} icon={dark ? Sun : Moon} name={dark ? 'Usar tema claro' : 'Usar tema escuro'} onClick={toggle} />
      <Action named={named} icon={LogOut} name="Sair" onClick={logout} />
      {editing && <ProfileModal onClose={() => setEditing(false)} onSaved={() => toast('Perfil salvo')} />}
      {createPortal(toastNode, document.body)}
    </div>
  )
}
