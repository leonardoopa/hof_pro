import { Check, MessageCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatBRL } from '../finance/money'
import { formatAmount } from '../planning/regions'
import { HIDDEN_NAME, dueLabel, waLink } from '../returns/message'
import { confirmMessage, reviewMessage } from './confirm'
import { ddmm, fromDay, hhmm } from './dates'

const STEP_OF = { sem_anamnese: 'anamnese', sem_termo: 'prontuario', sem_lote: 'planejamento', intercorrencia_aberta: 'intercorrencias', plano_sem_aplicacao: 'planejamento' }

/** Botão do WhatsApp com a mensagem pronta. Sem telefone válido, diz isso no lugar do botão. */
function Message({ phone, text, label }) {
  const link = waLink(phone, text)
  if (!link) return <span className="muted">Sem telefone</span>
  return (
    <a className="btn small" href={link} target="_blank" rel="noopener noreferrer" aria-label={label}>
      <MessageCircle size={16} aria-hidden="true" /> WhatsApp
    </a>
  )
}

const patientPage = (id, step) => ['/pacientes', id, step].filter(Boolean).join('/')

function Confirm({ data, now, busy, onStatus }) {
  return data.next_day.visits.map((v) => {
    const missing = v.overview ? v.overview.anamnesis === 'ausente' && 'Anamnese não preenchida' : 'Paciente novo, sem ficha'
    return (
      <li key={v.id} className="timed">
        <span className="figure">{hhmm(v.starts_at)}</span>
        <span className="task-who">
          <strong>{v.name}</strong>
          <span>{v.kind || 'Sem procedimento'}</span>
          {missing && <span className="warn">{missing}</span>}
        </span>
        {v.status === 'agendado' ? (
          <span className="task-actions">
            {!v.hidden && <Message phone={v.phone} text={confirmMessage(v, now)} label={`WhatsApp: pedir confirmação a ${v.name}`} />}
            <button type="button" className="btn small" disabled={busy} onClick={() => onStatus(v, 'confirmado')} aria-label={`${v.name} já confirmou`}>
              Já confirmou
            </button>
          </span>
        ) : (
          <span className="queue-state ok">
            <Check size={15} strokeWidth={2.2} aria-hidden="true" /> {v.status === 'confirmado' ? 'Confirmado' : 'Encerrado'}
          </span>
        )}
      </li>
    )
  })
}

function Reviews({ data, onBook }) {
  return data.reviews.map((r) => (
    <li key={r.patient_id} className="timed">
      <span className="figure">{r.days} dias</span>
      <span className="task-who">
        <strong><Link to={patientPage(r.patient_id, 'evolucao')}>{r.name}</Link></strong>
        <span>Toxina em {ddmm(r.applied_at)}</span>
      </span>
      <span className="task-actions">
        {!r.hidden && <Message phone={r.phone} text={reviewMessage(r)} label={`WhatsApp: chamar ${r.name} para a revisão`} />}
        <button type="button" className="btn small" onClick={() => onBook({ ...r, kind: 'Revisão' })} aria-label={`Agendar revisão de ${r.name}`}>
          Agendar
        </button>
      </span>
    </li>
  ))
}

function Returns({ data, onBook }) {
  return data.returns.items.map((r) => (
    <li key={`${r.patient_id}-${r.kind}`}>
      <span className="task-who">
        <strong><Link to={patientPage(r.patient_id, 'historico')}>{r.patient_name}</Link></strong>
        <span>{dueLabel(r.days_overdue)}, {r.kind}</span>
      </span>
      <span className="task-actions">
        <Message phone={r.phone} text={r.message} label={`WhatsApp: chamar ${r.patient_name} para o retorno`} />
        {r.patient_name !== HIDDEN_NAME && (
          <button
            type="button"
            className="btn small"
            onClick={() => onBook({ patient_id: r.patient_id, name: r.patient_name, phone: r.phone, kind: 'Retorno' })}
            aria-label={`Agendar retorno de ${r.patient_name}`}
          >
            Agendar
          </button>
        )}
      </span>
    </li>
  ))
}

function Pending({ data }) {
  return data.pending.items.map((i) => (
    <li key={`${i.patient_id}-${i.code}-${i.ref.id}`}>
      <span className="task-who">
        <strong>{i.patient_name}</strong>
        <span>{i.message}</span>
      </span>
      <span className="task-actions">
        <Link className="btn small" to={patientPage(i.patient_id, STEP_OF[i.code])} aria-label={`Resolver a pendência de ${i.patient_name}`}>
          Resolver
        </Link>
      </span>
    </li>
  ))
}

const lotDays = (days) => (days < 0 ? `Venceu há ${-days} ${days === -1 ? 'dia' : 'dias'}` : days === 0 ? 'Vence hoje' : `Vence em ${days} ${days === 1 ? 'dia' : 'dias'}`)

function Lots({ data }) {
  return [...data.lots.expired, ...data.lots.expiring].map((l) => (
    <li key={l.id}>
      <span className="task-who">
        <strong>{l.product_label}</strong>
        <span>Lote {l.number}, saldo de {formatAmount(l.balance)} {l.unit}</span>
      </span>
      <span className={`queue-state ${l.expired ? 'bad' : 'warn'}`}>{lotDays(l.days_to_expire)}</span>
    </li>
  ))
}

function Balances({ data }) {
  return data.open_balance.items.map((b) => (
    <li key={b.budget_id}>
      <span className="task-who">
        <strong><Link to={patientPage(b.patient_id)}>{b.patient_name}</Link></strong>
        <span>Orçamento nº {b.budget_id}</span>
      </span>
      <span className="task-actions">
        <span className="figure">{formatBRL(b.balance_cents)}</span>
        <Link className="btn small" to={`/financeiro?orcamento=${b.budget_id}`} aria-label={`Abrir orçamento nº ${b.budget_id} de ${b.patient_name}`}>
          Abrir orçamento
        </Link>
      </span>
    </li>
  ))
}

const PANELS = {
  confirmar: { List: Confirm, lead: (d) => fromDay(d.next_day.date).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) },
  revisoes: { List: Reviews, lead: () => 'De 12 a 30 dias depois da toxina e sem horário marcado. É um lembrete de atendimento, não recomendação clínica.' },
  retornos: { List: Returns, lead: () => 'Já passou o intervalo do produto. É um lembrete de atendimento, não recomendação clínica.', all: ['/retornos', 'Ver todos os retornos'] },
  pendencias: { List: Pending, lead: () => 'O que falta no prontuário de quem já foi atendido.', all: ['/pendencias', 'Ver todas as pendências'] },
  lotes: { List: Lots, lead: () => 'Lote vencido não entra em plano novo.', all: ['/estoque', 'Ir ao estoque'] },
  valores: { List: Balances, lead: (d) => `${formatBRL(d.open_balance.cents)} a receber de orçamentos aprovados.`, all: ['/financeiro', 'Ir ao financeiro'] },
}

/** Uma tarefa aberta: a lista de quem (ou do que) ela trata, com a ação ao lado de cada linha. */
export default function TaskPanel({ task, data, now, busy, onStatus, onBook }) {
  const { List, lead, all } = PANELS[task.id]
  return (
    <section className="task-panel" aria-label={task.title}>
      <h2>{task.title}</h2>
      <p>{lead(data)}</p>
      <ul className="task-list">
        <List data={data} now={now} busy={busy} onStatus={onStatus} onBook={onBook} />
      </ul>
      {all && (
        <Link className="btn" to={all[0]}>
          {all[1]}
        </Link>
      )}
    </section>
  )
}
