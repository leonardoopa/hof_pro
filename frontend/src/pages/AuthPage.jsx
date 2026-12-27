import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useLayoutEffect, useState } from 'react'
import { Link, useNavigationType, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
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

/** A conta nasce do convite que vai no link de quem assinou. Sem ele, ou com um que não vale mais, não há formulário. */
function useInvite(wanted) {
  const invite = useSearchParams()[0].get('convite') ?? ''
  const [refused, setRefused] = useState(null)
  useEffect(() => {
    if (!wanted || !invite) return
    api.checkInvite(invite).catch((err) => {
      if (err.status === 404) setRefused(invite) // sem resposta do servidor, quem decide é o envio
    })
  }, [wanted, invite])
  return { invite, refused: refused === invite }
}

function Closed({ title, used }) {
  return (
    <div className="auth-closed">
      <h1>{title}</h1>
      <p className="lead">
        {used
          ? 'Ele já criou uma conta ou foi cancelado. Se a conta é sua, entre com seu e-mail e senha.'
          : 'A conta é criada depois da assinatura: confirmado o pagamento, você recebe o link pelo WhatsApp.'}
      </p>
      <Link to={used ? '/entrar' : '/#preco'} className="btn primary wide">
        {used ? 'Entrar' : 'Ver o plano'}
      </Link>
      <p className="auth-switch">
        {used ? 'Ainda não assinou?' : 'Já tem conta?'}{' '}
        <Link to={used ? '/#preco' : '/entrar'}>{used ? 'Ver o plano' : 'Entrar'}</Link>
      </p>
    </div>
  )
}

export default function AuthPage({ mode }) {
  const { login, register, ended } = useAuth()
  const navigation = useNavigationType()
  const isRegister = mode === 'register'
  const { invite, refused } = useInvite(isRegister)
  const closed = isRegister && (!invite || refused)
  const shut = refused ? 'Este convite não vale mais' : 'Cadastro por convite'
  const title = closed ? shut : isRegister ? 'Criar conta' : 'Entrar'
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

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (isRegister) await register({ ...form, invite })
      else await login({ email: form.email, password: form.password })
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  return (
    <div className={`auth ${isRegister && !closed ? 'register' : ''}`.trim()}>
      <div className="auth-field violet">
        <div className="auth-brand">
          <div className="logo">HOF</div>
          <p>Planejamento estético facial</p>
        </div>
        <LineFace points={EXAMPLE} size="large" draw />
      </div>

      <main className="auth-sheet">
        {closed ? (
          <Closed title={title} used={refused} />
        ) : (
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
                  <Link to="/entrar" onClick={() => setError(null)}>
                    Entrar
                  </Link>
                </>
              ) : (
                <>
                  Ainda não assinou? <Link to="/#preco">Ver o plano</Link>
                </>
              )}
            </p>
          </form>
        )}
      </main>
    </div>
  )
}
