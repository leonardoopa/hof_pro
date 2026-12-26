import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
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

function Protected({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="boot">Carregando…</div>
  return user ? children : <Navigate to="/entrar" replace />
}

function PublicOnly({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="boot">Carregando…</div>
  return user ? <Navigate to="/hoje" replace /> : children
}

export default function App() {
  useEffect(() => {
    const warm = () => Object.values(screens).forEach((load) => load().catch(() => {}))
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1500))
    idle(warm)
  }, [])

  return (
    <Routes>
      <Route path="/entrar" element={<PublicOnly><AuthPage mode="login" /></PublicOnly>} />
      <Route path="/cadastro" element={<PublicOnly><AuthPage mode="register" /></PublicOnly>} />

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
