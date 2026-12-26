import { CheckCheck, History, NotebookPen, Receipt, Save } from 'lucide-react'
import ActionMenu from '../components/ActionMenu'
import { GROUPS, REGIONS } from './regions'

/** Uma linha só: o que se faz com o plano. O botão em destaque é o próximo passo dele: salvar o que mudou, marcar como aplicado
    ou começar outro. Onde não cabe (`compact`), só ele fica à vista e o resto vai para o menu. */
export default function PlannerBar({ compact, lead, plan, dirty, busy, hasNotes, sessions, sessionsOpen, sessionsRef, onRegion, onSessions, onNotes, onBudget, onApply, onNew, onSave }) {
  const applied = Boolean(plan?.applied_at)
  // guardado, com alguma dose e sem mudança: o que falta é aplicar
  const ready = !applied && !dirty && Boolean(plan?.points.some((p) => p.amount > 0))
  const quiet = compact ? 'btn ghost' : 'btn ghost small'
  const waitSave = dirty ? 'Salve o plano antes' : undefined
  const actions = (
    <>
      <select className="input region-jump" value="" onChange={(e) => e.target.value && onRegion(e.target.value)} aria-label="Ir para região">
        <option value="">Ir para região…</option>
        {GROUPS.map((group) => (
          <optgroup key={group.key} label={group.label}>
            {REGIONS.filter((r) => r.group === group.key).map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {sessions > 0 && (
        <button ref={compact ? undefined : sessionsRef} type="button" className={quiet} aria-expanded={sessionsOpen} onClick={onSessions}>
          <History size={16} /> Sessões anteriores <span className="count">{sessions}</span>
        </button>
      )}
      <button type="button" className={quiet} onClick={onNotes}>
        <NotebookPen size={16} /> Observações{hasNotes && <i className="has-notes" aria-label="com texto" />}
      </button>
      {!compact && <span className="bar-gap" />}
      {plan && (
        <button type="button" className={quiet} onClick={onBudget} disabled={busy || dirty} title={waitSave ?? 'Orçamento com os preços cadastrados no Financeiro'}>
          <Receipt size={16} /> Gerar orçamento
        </button>
      )}
      {plan && !applied && !(compact && ready) && (
        <button type="button" className={compact ? 'btn ghost' : `btn small ${ready ? 'primary' : ''}`.trim()} onClick={onApply} disabled={busy || dirty} title={waitSave}>
          <CheckCheck size={16} aria-hidden="true" /> Marcar como aplicado
        </button>
      )}
    </>
  )
  return (
    <header className="planner-bar">
      {lead}
      {compact ? <ActionMenu label="Mais opções do plano" buttonRef={sessionsRef}>{actions}</ActionMenu> : actions}
      {/* Plano aplicado fica travado: em vez de um salvar sem efeito, o caminho para continuar. */}
      {applied ? (
        <button type="button" className="btn primary" onClick={onNew} disabled={busy} aria-label="Novo plano a partir deste">
          {compact ? 'Novo plano' : 'Novo plano a partir deste'}
        </button>
      ) : compact && ready ? (
        <button type="button" className="btn primary" onClick={onApply} disabled={busy}>
          Marcar como aplicado
        </button>
      ) : (
        <button type="button" className={`btn ${ready ? '' : 'primary'}`.trim()} onClick={onSave} disabled={busy}>
          <Save size={16} aria-hidden="true" /> {busy ? 'Salvando…' : 'Salvar plano'}
        </button>
      )}
    </header>
  )
}
