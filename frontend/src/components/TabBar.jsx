import { Ellipsis } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import AccountActions from './AccountActions'
import Modal from './Modal'
import NavItem from './NavItem'
import { MORE_ITEMS, TAB_ITEMS } from './nav'

/** Menu do celular: as telas do dia à mão, com nome, e o resto na folha "Mais". */
export default function TabBar({ counts }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const inMore = MORE_ITEMS.some((item) => pathname.startsWith(item.to))
  const waiting = MORE_ITEMS.some((item) => item.count && counts?.[item.count] > 0)
  const close = () => setOpen(false)
  return (
    <>
      <nav className="tabbar" aria-label="Principal">
        {TAB_ITEMS.map((item) => (
          <NavItem key={item.to} item={item} counts={counts} />
        ))}
        <button type="button" className={inMore ? 'active' : ''} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
          <Ellipsis size={20} strokeWidth={1.75} aria-hidden="true" />
          <span className="nav-label">Mais</span>
          {waiting && <span className="nav-dot" aria-hidden="true" />}
        </button>
      </nav>
      {open && (
        <Modal title="Mais" className="more-sheet" onClose={close}>
          <nav className="nav" aria-label="Outras telas">
            {MORE_ITEMS.map((item) => (
              <NavItem key={item.to} item={item} counts={counts} onClick={close} />
            ))}
          </nav>
          <div className="account">
            <strong>{user.full_name}</strong>
            <span>{user.professional_title || user.email}</span>
          </div>
          <AccountActions named />
          {/* fica onde estava "Mais": o segundo toque no mesmo lugar fecha, em vez de cair em "Sair" */}
          <button type="button" className="btn wide" onClick={close}>
            Fechar
          </button>
        </Modal>
      )}
    </>
  )
}
