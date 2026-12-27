import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useLayoutEffect, useState } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import ErrorList from '../components/ErrorList'
import LineFace from '../components/LineFace'
import { MODEL_TEMPLATE } from '../planning/modelFace'

const EMPTY = { full_name: '', professional_title: '', license_number: '', email: '', password: '' }

// Plano de exemplo no rosto da entrada: só decoração, com as posições do próprio template.
const EXAMPLE = Object.entries({
  frontal_lateral_d: 'botox',
  frontal_medial_d: 'botox',
  frontal_medial_e: 'botox',
  frontal_lateral_e: 'botox',
  corrugador_medial_d: 'botox',
  corrugador_medial_e: 'botox',
  eminencia: 'preenchimento',
  sulco: 'preenchimento',
  comissura_d: 'skinbooster',
  comissura_e: 'skinbooster',
  corpo: 'bioestimulador',
}).flatMap(([key, treatment]) =>
  MODEL_TEMPLATE.filter((p) => p.point_key === key && p.region !== 'prejowl').map(({ x, y }) => ({ x, y, treatment })),
)

export default function AuthPage({ mode }) {
  const { login, register, ended } = useAuth()
  const { state } = useLocation() // o endereço pedido passa de uma tela para a outra
  const navigation = useNavigationType()
  const isRegister = mode === 'register'
  const title = isRegister ? 'Criar conta' : 'Entrar'
  const lead = isRegister
    ? 'Cadastre-se para guardar os prontuários dos seus pacientes.'
    : ended === 'venceu'
      ? 'Sua sessão terminou. Entre de novo para voltar de onde parou.'
      : 'Acesse o painel com seu e-mail e senha.'
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    document.title = `${title} | HOF PRO`
  }, [title])
  // A página pública é longa, e quem vem dela chega rolado. Ao voltar, o navegador devolve a posição.
  useLayoutEffect(() => {
    if (navigation !== 'POP') window.scrollTo(0, 0)
  }, [mode, navigation])

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })
  const clearError = () => setError(null)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (isRegister) await register(form)
      else await login({ email: form.email, password: form.password })
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  return (
    <div className={`auth ${isRegister ? 'register' : ''}`.trim()}>
      <div className="auth-field violet">
        <div className="auth-brand">
          <div className="logo">HOF</div>
          <p>Planejamento estético facial</p>
        </div>
        <LineFace points={EXAMPLE} size="large" draw />
      </div>

      <main className="auth-sheet">
        <form onSubmit={submit}>
          <h1>{title}</h1>
          <p className="lead">{lead}</p>

          <ErrorList error={error} />

          {isRegister && (
            <>
              <label className="field">
                <span>Nome completo</span>
                <input className="input" value={form.full_name} onChange={set('full_name')} required minLength={2} autoComplete="name" />
              </label>
              <div className="form-row">
                <label className="field">
                  <span>Título</span>
                  <input className="input" placeholder="Cirurgiã-Dentista" value={form.professional_title} onChange={set('professional_title')} />
                </label>
                <label className="field">
                  <span>Registro no CRO</span>
                  <input className="input" value={form.license_number} onChange={set('license_number')} />
                </label>
              </div>
            </>
          )}

          <label className="field">
            <span>E-mail</span>
            <input className="input" type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
          </label>
          <div className="field">
            <label htmlFor="senha">Senha</label>
            <div className="password">
              <input
                id="senha"
                className="input"
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={set('password')}
                required
                minLength={isRegister ? 8 : undefined}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                aria-describedby={isRegister ? 'senha-regra' : undefined}
              />
              <button
                type="button"
                className="icon-btn plain"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {isRegister && (
              <p id="senha-regra" className="field-hint">
                Pelo menos 8 caracteres.
              </p>
            )}
          </div>

          <button className="btn primary wide" disabled={busy}>
            {busy ? 'Aguarde…' : title}
          </button>

          <p className="auth-switch">
            {isRegister ? (
              <>
                Já tem conta?{' '}
                <Link to="/entrar" state={state} onClick={clearError}>
                  Entrar
                </Link>
              </>
            ) : (
              <>
                Primeiro acesso?{' '}
                <Link to="/cadastro" state={state} onClick={clearError}>
                  Criar conta
                </Link>
              </>
            )}
          </p>
        </form>
      </main>
    </div>
  )
}
