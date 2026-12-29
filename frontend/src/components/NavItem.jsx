import { NavLink } from 'react-router-dom'

/** Item de menu com o número do que pede ação. O leitor de tela ouve "Retornos 3 vencidos". */
export default function NavItem({ item, counts, onClick }) {
  const n = item.count ? (counts?.[item.count] ?? 0) : 0
  const Icon = item.icon
  return (
    <NavLink to={item.to} onClick={onClick}>
      <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
      <span className="nav-label">{item.label}</span>
      {n > 0 && (
        <span className="nav-count">
          <span aria-hidden="true">{n > 99 ? '99+' : n}</span>
          <span className="sr-only">
            {n} {item.unit[n === 1 ? 0 : 1]}
          </span>
        </span>
      )}
    </NavLink>
  )
}
