import { useAuth } from '../auth/AuthContext'
import AccountActions from './AccountActions'
import NavItem from './NavItem'
import { NAV_GROUPS } from './nav'

/** Menu lateral do computador. No celular quem aparece é TabBar. */
export default function Rail({ counts }) {
  const { user } = useAuth()
  return (
    <aside className="rail">
      <div className="logo">HOF</div>
      <nav className="nav" aria-label="Principal">
        {NAV_GROUPS.map((group) => (
          <div key={group[0].to} className="nav-group">
            {group.map((item) => (
              <NavItem key={item.to} item={item} counts={counts} />
            ))}
          </div>
        ))}
      </nav>
      <div className="account">
        <strong>{user.full_name}</strong>
        <span>{user.professional_title || user.email}</span>
        <AccountActions />
      </div>
    </aside>
  )
}
