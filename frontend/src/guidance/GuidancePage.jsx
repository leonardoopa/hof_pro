import { Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import LineFace from '../components/LineFace'
import { SheetHead, SheetSign } from '../components/Sheet'
import Skeleton from '../components/Skeleton'
import { pageRule, usePrintTitle } from '../components/print'
import { faceMapPoints } from '../planning/faceMap'
import { ddmmyyyy, hhmm, longDate } from '../today/dates'
import { splitCare, summary } from './care'
import '../styles/guidance.css'

const dayAndTime = (iso) =>
  `${new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}, às ${hhmm(iso)}`

function Care({ title, items }) {
  return (
    <section className="sheet-section" aria-label={title}>
      <h2>{title}</h2>
      <ul className="care-list">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  )
}

/** Folha que o paciente leva: o que foi feito, os cuidados de cada tratamento e quando procurar o consultório. */
function GuidanceSheet({ patient, plan, guidance, next }) {
  const { professional, sections } = guidance
  const rows = summary(plan.points)
  const points = patient.anonymized_at ? [] : faceMapPoints(plan)
  const { care, warnings } = splitCare(sections)
  const facts = [
    ['Paciente', patient.full_name],
    plan.applied_at ? ['Aplicado em', longDate(plan.applied_at)] : ['Planejado em', longDate(plan.created_at)],
    ['Próximo horário', next && dayAndTime(next.starts_at)],
  ].filter(([, text]) => text)

  return (
    <article className="sheet">
      <SheetHead
        professional={professional}
        title="h2"
        name={
          <>
            Resumo e orientações <span className="care-nowrap">pós-procedimento</span>
          </>
        }
        face={points.length > 0 && { points, title: `${points.length} ${points.length === 1 ? 'ponto' : 'pontos'} ${plan.applied_at ? 'aplicado' : 'planejado'}${points.length === 1 ? '' : 's'}` }}
      >
        <dl className="sheet-facts">
          {facts.map(([name, text]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </SheetHead>

      <section className="sheet-section" aria-label="Resumo do plano">
        <h2>Resumo do plano</h2>
        {rows.length === 0 ? (
          <p className="muted">Nenhuma aplicação com quantidade definida neste plano.</p>
        ) : (
          <table className="table stack">
            <thead>
              <tr>
                <th>Tratamento</th>
                <th>Regiões</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ key, label, color, regions, total }) => (
                <tr key={key}>
                  <td>
                    <span className="care-treatment">
                      <i className="t-dot" style={{ '--c': color }} aria-hidden="true" /> {label}
                    </span>
                  </td>
                  <td>{regions}</td>
                  <td className="num main-value">{total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {plan.notes && <p className="care-notes">{plan.notes}</p>}
      </section>

      {care.map((text) => (
        <Care key={text.title} {...text} />
      ))}

      {warnings.length > 0 && (
        <section className="care-warning" aria-label="Quando procurar o consultório">
          <h2>Quando procurar o consultório</h2>
          <dl>
            {warnings.map(({ title, items }) => (
              <div key={title}>
                {warnings.length > 1 && <dt>{title}</dt>}
                {items.map((item) => (
                  <dd key={item}>{item}</dd>
                ))}
              </div>
            ))}
          </dl>
        </section>
      )}

      <SheetSign professional={professional} patient={patient.full_name}>
        <p className="care-foot">
          Estas orientações são gerais e não substituem a avaliação individual. Em caso de dúvida, dor intensa ou qualquer
          alteração que o preocupe, entre em contato com o profissional responsável. Os resultados variam de pessoa para
          pessoa e não são garantidos.
        </p>
      </SheetSign>
    </article>
  )
}

export default function GuidancePage() {
  const { patient, overview } = useOutletContext()
  const [plans, setPlans] = useState(null)
  const [planId, setPlanId] = useState(null)
  const [open, setOpen] = useState(null) // { plan, guidance } do plano escolhido
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    api.plans
      .list(patient.id)
      .then((list) => {
        if (!alive) return
        setPlans(list)
        setPlanId(list[0]?.id ?? null)
      })
      .catch((err) => alive && setError(err))
    return () => {
      alive = false
    }
  }, [patient.id, patient.anonymized_at])

  useEffect(() => {
    if (planId == null) return
    let alive = true
    setOpen(null)
    Promise.all([api.guidance.forPatient(patient.id, planId), api.plans.get(planId)])
      .then(([guidance, plan]) => alive && setOpen({ guidance, plan }))
      .catch((err) => alive && setError(err))
    return () => {
      alive = false
    }
  }, [patient.id, patient.anonymized_at, planId])

  const printed = open && `Orientações para ${patient.full_name}`
  usePrintTitle(printed)

  if (!plans) return error ? <ErrorList error={error} /> : <Skeleton rows={6} />

  if (plans.length === 0) {
    return (
      <div className="empty-state">
        <LineFace size="small" />
        <h2>Resumo e orientações</h2>
        <p>Ainda não há plano de tratamento. Monte o planejamento facial para gerar o resumo e as orientações do paciente.</p>
        <Link className="btn primary" to="../planejamento">
          Ir para o planejamento
        </Link>
      </div>
    )
  }

  const missing = open?.guidance.treatments_without_template ?? []
  return (
    <div className="guidance">
      <div className="guidance-bar">
        {plans.length > 1 && (
          <label>
            <span>Plano</span>
            <select className="input" value={planId ?? ''} onChange={(e) => setPlanId(Number(e.target.value))}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {[p.title, ddmmyyyy(p.applied_at ?? p.created_at)].filter(Boolean).join(', ')}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="btn primary" onClick={() => window.print()} disabled={!open}>
          <Printer size={17} /> Imprimir ou salvar em PDF
        </button>
      </div>
      <div className="guidance-desk">
        <ErrorList error={error} />
        {missing.length > 0 && (
          <div className="alert warn no-print">
            Ainda não há orientações cadastradas para {missing.join(', ')}: a folha sai sem elas. O cadastro é feito no admin,
            em Orientações.
          </div>
        )}
        {open ? (
          <>
            <style>{pageRule(printed)}</style>
            <GuidanceSheet patient={patient} next={overview?.next_appointment} {...open} />
          </>
        ) : (
          !error && (
            <div className="sheet">
              <Skeleton rows={6} />
            </div>
          )
        )}
      </div>
    </div>
  )
}
