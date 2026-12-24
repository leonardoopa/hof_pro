import { LogOut, Moon, Sun } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { useTheme } from '../theme'

/** Tema e saída, no rodapé do trilho e na folha "Mais" do celular. */
export default function AccountActions() {
  const { logout } = useAuth()
  const { theme, toggle } = useTheme()
  const dark = theme === 'dark'
  return (
    <div className="account-actions">
      <button type="button" className="icon-btn" onClick={toggle} aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'} title={dark ? 'Tema claro' : 'Tema escuro'}>
        {dark ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      <button type="button" className="icon-btn" onClick={logout} aria-label="Sair" title="Sair">
        <LogOut size={18} />
      </button>
    </div>
  )
}
