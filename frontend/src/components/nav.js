import { BarChart3, CalendarDays, ClipboardCheck, ListTodo, Package, Repeat, Users, Wallet } from 'lucide-react'

// Menu principal, em três grupos: o dia, o que ficou por fazer, a clínica. count é a chave em /api/nav-counts.
const TODAY = { to: '/hoje', label: 'Hoje', icon: ListTodo }
const AGENDA = { to: '/agenda', label: 'Agenda', icon: CalendarDays }
const PATIENTS = { to: '/pacientes', label: 'Pacientes', icon: Users }
const RETURNS = { to: '/retornos', label: 'Retornos', icon: Repeat, count: 'returns_overdue', unit: ['vencido', 'vencidos'] }
const PENDING = { to: '/pendencias', label: 'Pendências', icon: ClipboardCheck, count: 'pending_high', unit: ['de prioridade alta', 'de prioridade alta'] }
const STOCK = { to: '/estoque', label: 'Estoque', icon: Package, count: 'lots_alert', unit: ['lote vencido ou vencendo', 'lotes vencidos ou vencendo'] }
const FINANCE = { to: '/financeiro', label: 'Financeiro', icon: Wallet }
const REPORTS = { to: '/relatorios', label: 'Relatórios', icon: BarChart3 }

export const NAV_GROUPS = [[TODAY, AGENDA, PATIENTS], [RETURNS, PENDING], [STOCK, FINANCE, REPORTS]]

// No celular cabem cinco: quatro telas e "Mais", com o resto.
export const TAB_ITEMS = [TODAY, AGENDA, PATIENTS, RETURNS]
export const MORE_ITEMS = [PENDING, STOCK, FINANCE, REPORTS]

const TITLES = [...NAV_GROUPS.flat(), { to: '/pacientes/', label: 'Ficha do paciente' }].sort((a, b) => b.to.length - a.to.length)

/** Título da aba do navegador. O nome do paciente fica de fora: a aba e o histórico aparecem para quem estiver perto. */
export const titleFor = (pathname) => {
  const page = TITLES.find((item) => pathname.startsWith(item.to))
  return page ? `${page.label} | HOF PRO` : 'HOF PRO'
}
