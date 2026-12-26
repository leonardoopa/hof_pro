import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import AppLayout from './components/AppLayout'
import AuthPage from './pages/AuthPage'
import PatientHome from './pages/PatientHome'
import PatientsPage from './pages/PatientsPage'
import PatientWorkspace from './pages/PatientWorkspace'
import TodayPage from './today/TodayPage'

// Cada tela chega quando é aberta; as outras vêm em seguida, com a tela parada, para a próxima troca ser imediata.
const screens = {
  AgendaPage: () => import('./agenda/AgendaPage'),
  AnamnesisStep: () => import('./pages/AnamnesisStep'),
  ConsentStep: () => import('./pages/ConsentStep'),
  InventoryPage: () => import('./pages/InventoryPage'),
  CompliancePage: () => import('./compliance/CompliancePage'),
  FinancePage: () => import('./finance/FinancePage'),
  ReturnsPage: () => import('./returns/ReturnsPage'),
  TimelineStep: () => import('./pages/TimelineStep'),
  EvolutionPage: () => import('./evolution/EvolutionPage'),
  GuidancePage: () => import('./guidance/GuidancePage'),
  PlanningStep: () => import('./pages/PlanningStep'),
  RecordPage: () => import('./record/RecordPage'),
  ReportsPage: () => import('./reports/ReportsPage'),
  SafetyStep: () => import('./pages/SafetyStep'),
}
const LandingPage = lazy(() => import('./landing/LandingPage'))
const AgendaPage = lazy(screens.AgendaPage)
const AnamnesisStep = lazy(screens.AnamnesisStep)
const ConsentStep = lazy(screens.ConsentStep)
const InventoryPage = lazy(screens.InventoryPage)
const CompliancePage = lazy(screens.CompliancePage)
const FinancePage = lazy(screens.FinancePage)
const ReturnsPage = lazy(screens.ReturnsPage)
const TimelineStep = lazy(screens.TimelineStep)
const EvolutionPage = lazy(screens.EvolutionPage)
const GuidancePage = lazy(screens.GuidancePage)
const PlanningStep = lazy(screens.PlanningStep)
const RecordPage = lazy(screens.RecordPage)
const ReportsPage = lazy(screens.ReportsPage)
const SafetyStep = lazy(screens.SafetyStep)

/** O que há antes de saber de quem é a sessão: carregando ou, sem resposta do servidor, o aviso e outra tentativa. */
function Boot() {
  const { error, retry } = useAuth()
  if (!error) return <div className="boot">Carregando…</div>
  return (
    <div className="boot" role="alert">
      <p>{error.status ? 'O servidor não respondeu.' : error.message}</p>
      <button type="button" className="btn primary" onClick={retry}>
        Tentar de novo
      </button>
    </div>
  )
}

/** Sem sessão, a entrada guarda o endereço pedido. Quem escolheu sair começa do início. */
function Protected({ children }) {
  const { user, loading, error, ended } = useAuth()
  const { pathname, search } = useLocation()
  if (loading || error) return <Boot />
  return user ? children : <Navigate to="/entrar" replace state={ended === 'saiu' ? null : { from: pathname + search }} />
}

/** Entrar leva ao endereço pedido; conta nova (`fresh`) começa do início, porque o endereço era de outra pessoa. */
function PublicOnly({ fresh, children }) {
  const { user, loading, error } = useAuth()
  const { state } = useLocation()
  if (loading || error) return <Boot />
  return user ? <Navigate to={(!fresh && state?.from) || '/hoje'} replace /> : children
}

export default function App() {
  const visiting = useLocation().pathname === '/' // na página pública, as telas do sistema não são baixadas

  useEffect(() => {
    if (visiting) return
    const warm = () => Object.values(screens).forEach((load) => load().catch(() => {}))
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1500))
    idle(warm)
  }, [visiting])

  return (
    <Routes>
      <Route
        path="/"
        element={
          <PublicOnly>
            <Suspense fallback={<div className="boot">Carregando…</div>}>
              <LandingPage />
            </Suspense>
          </PublicOnly>
        }
      />
      <Route path="/entrar" element={<PublicOnly><AuthPage mode="login" /></PublicOnly>} />
      <Route path="/cadastro" element={<PublicOnly fresh><AuthPage mode="register" /></PublicOnly>} />

      <Route element={<Protected><AppLayout /></Protected>}>
        <Route path="/hoje" element={<TodayPage />} />
        <Route path="/pacientes" element={<PatientsPage />} />
        <Route path="/pacientes/:patientId" element={<PatientWorkspace />}>
          <Route index element={<PatientHome />} />
          <Route path="anamnese" element={<AnamnesisStep />} />
          <Route path="planejamento" element={<PlanningStep />} />
          <Route path="evolucao" element={<EvolutionPage />} />
          <Route path="prontuario" element={<ConsentStep />} />
          <Route path="resumo" element={<GuidancePage />} />
          <Route path="intercorrencias" element={<SafetyStep />} />
          <Route path="historico" element={<TimelineStep />} />
        </Route>
        <Route path="/agenda" element={<AgendaPage />} />
        <Route path="/estoque" element={<InventoryPage />} />
        <Route path="/relatorios" element={<ReportsPage />} />
        <Route path="/retornos" element={<ReturnsPage />} />
        <Route path="/pendencias" element={<CompliancePage />} />
        <Route path="/financeiro" element={<FinancePage />} />
      </Route>

      {/* documento: sem menu, para ler e imprimir */}
      <Route
        path="/pacientes/:patientId/ficha"
        element={
          <Protected>
            <Suspense fallback={<div className="boot">Carregando…</div>}>
              <RecordPage />
            </Suspense>
          </Protected>
        }
      />

      <Route path="*" element={<Navigate to="/hoje" replace />} />
    </Routes>
  )
}
