import { AlertOctagon, Check, ChevronRight, ClipboardCopy, Clock, Plus } from 'lucide-react'
import { useCallback, useEffect, useId, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { api } from '../api/client'
import ConfirmModal from '../components/ConfirmModal'
import ErrorList from '../components/ErrorList'
import LineFace from '../components/LineFace'
import Modal from '../components/Modal'
import Skeleton from '../components/Skeleton'
import { useToast } from '../components/Toast'
import { useNow } from '../components/useNow'
import { LINE_FACE_BOX } from '../planning/lineFace'
import { parseAmount } from '../planning/regions'
import { lotLabel } from '../planning/technique'
import { hhmm } from '../today/dates'
import { KINDS, OUTCOMES, SEVERITIES, SIGNS, labelIn } from './adverseEvents'
import { anvisaText, applicationOption, elapsed, eventsSentence, factsOf, hyaluronidaseLots, onsetText, openFirst, placeOf, regionMarks } from './safety'

// Passos sem dose: a regra do projeto é não mostrar dose até a validação por profissional.
const STEPS = [
  'Pare a injeção na hora.',
  'Confira os sinais abaixo e marque o que vê.',
  'Se o produto é ácido hialurônico: hialuronidase na área afetada, conforme o protocolo da clínica. Reavalie a perfusão e repita até ela voltar.',
  'Calor local e massagem da área.',
  'Qualquer alteração visual, dor ocular ou sinal neurológico: emergência. Encaminhe na hora para oftalmologia ou pronto-socorro.',
  'Registre a conduta e acompanhe o paciente nos dias seguintes.',
]

const nowLocal = () => {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

// O que se preenche numa intercorrência. O protocolo de oclusão é o mesmo registro, com a hora em que começou.
const BLANK = { application_id: '', signs: [], description: '', conduct: '', hyaluronidase_lot_id: '', hyaluronidase_amount: '' }
const newEvent = () => ({ ...BLANK, kind: 'nodulo', severity: 'leve', onset_at: nowLocal() })
const newProtocol = () => ({ ...BLANK, kind: 'oclusao_vascular', severity: 'grave', onset_at: nowLocal(), startedAt: new Date() })
const untouched = (draft) => Object.keys(BLANK).every((field) => !draft[field].length)

/** Protocolo em andamento de cada paciente. Vive fora da tela: fechar a janela ou trocar de etapa não para o cronômetro nem perde os sinais. */
const running = new Map()

function useProtocol(patientId) {
  const [protocol, setProtocol] = useState(() => running.get(patientId) ?? null)
  const change = (next) => {
    if (next) running.set(patientId, next)
    else running.delete(patientId)
    setProtocol(next)
  }
  return [protocol, change]
}

function Stopwatch({ since }) {
  const now = useNow(1000)
  return elapsed(now - since)
}

/** Alto da janela do protocolo, sempre à vista: o cronômetro e, marcado um sinal de emergência, o que fazer agora. */
function ProtocolHead({ startedAt, urgent }) {
  return (
    <div className={`protocol-head ${urgent ? 'urgent' : ''}`.trim()}>
      <span className="figure" role="timer">
        <Stopwatch since={startedAt} />
      </span>
      {urgent ? (
        <p role="alert">
          <strong>Sinal visual ou neurológico: emergência.</strong> Encaminhe agora para oftalmologia ou pronto-socorro.
        </p>
      ) : (
        <p>Protocolo iniciado às {hhmm(startedAt)}</p>
      )}
    </div>
  )
}

/** O passo a passo da oclusão vascular e os sinais, em alvos grandes. */
function Protocol({ startedAt, signs, onToggle }) {
  return (
    <>
      <ProtocolHead startedAt={startedAt} urgent={SIGNS.some((s) => s.urgent && signs.includes(s.key))} />
      <ol className="protocol-steps">
        {STEPS.map((step, i) => (
          <li key={step}>
            <span className="figure">{i + 1}</span> <span>{step}</span>
          </li>
        ))}
      </ol>
      <fieldset className="signs">
        <legend>Sinais observados</legend>
        {SIGNS.map((s) => (
          <label key={s.key} className={`sign ${s.urgent ? 'urgent' : ''}`.trim()}>
            <input type="checkbox" checked={signs.includes(s.key)} onChange={() => onToggle(s.key)} />
            <span>{s.label}</span>
            {s.urgent && <AlertOctagon size={19} aria-hidden="true" />}
          </label>
        ))}
      </fieldset>
      <p className="protocol-ref">
        Referências: Cohen JL et al., consenso de oclusão vascular (Aesthetic Surgery Journal, 2015); guia CMAC de oclusão por
        ácido hialurônico (JCAD, 2021); força-tarefa ASDS de eventos adversos com preenchedor. Não substitui o julgamento clínico.
      </p>
      <h3>Registro</h3>
    </>
  )
}

/** draft: o que está preenchido, guardado por quem abre a janela. Com startedAt, é o protocolo de oclusão. */
function EventModal({ patientId, draft, onChange, applications, lots, onClose, onSaved }) {
  const occlusion = Boolean(draft.startedAt)
  const { signs } = draft
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (field) => (e) => onChange({ ...draft, [field]: e.target.value })
  const toggle = (key) => onChange({ ...draft, signs: signs.includes(key) ? signs.filter((k) => k !== key) : [...signs, key] })

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const body = {
        kind: draft.kind,
        severity: draft.severity,
        onset_at: new Date(draft.onset_at).toISOString(),
        signs,
        description: draft.description,
        conduct: draft.conduct,
        application_id: draft.application_id ? Number(draft.application_id) : null,
        protocol_started_at: draft.startedAt?.toISOString() ?? null,
      }
      if (draft.hyaluronidase_lot_id) {
        body.hyaluronidase_lot_id = Number(draft.hyaluronidase_lot_id)
        body.hyaluronidase_amount = parseAmount(draft.hyaluronidase_amount) || null
      }
      onSaved(await api.safety.create(patientId, body))
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  return (
    <Modal
      title={occlusion ? 'Protocolo de oclusão vascular' : 'Registrar intercorrência'}
      onClose={onClose}
      className={occlusion ? 'wide protocol' : 'wide'}
    >
      <form onSubmit={submit}>
        {occlusion && <Protocol startedAt={draft.startedAt} signs={signs} onToggle={toggle} />}

        <ErrorList error={error} />
        <div className="form-row event-when">
          {!occlusion && (
            <label className="field">
              <span>Tipo</span>
              <select className="input" value={draft.kind} onChange={set('kind')}>
                {KINDS.map((k) => (
                  <option key={k.key} value={k.key}>
                    {k.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            <span>Gravidade</span>
            <select className="input" value={draft.severity} onChange={set('severity')}>
              {SEVERITIES.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Início</span>
            <input className="input" type="datetime-local" value={draft.onset_at} onChange={set('onset_at')} required />
          </label>
        </div>
        <label className="field">
          <span>Aplicação relacionada (opcional)</span>
          <select className="input" value={draft.application_id} onChange={set('application_id')}>
            <option value="">Nenhuma / não sei</option>
            {applications.map((row) => (
              <option key={row.id} value={row.id}>
                {applicationOption(row)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Descrição</span>
          <textarea className="input" value={draft.description} onChange={set('description')} maxLength={5000} />
        </label>
        <label className="field">
          <span>Conduta</span>
          <textarea className="input" value={draft.conduct} onChange={set('conduct')} maxLength={5000} />
        </label>
        <div className="form-row">
          <label className="field">
            <span>Hialuronidase usada (lote)</span>
            <select className="input" value={draft.hyaluronidase_lot_id} onChange={set('hyaluronidase_lot_id')}>
              <option value="">Não usada</option>
              {lots.map((lot) => (
                <option key={lot.id} value={lot.id}>
                  {lotLabel(lot)}
                </option>
              ))}
            </select>
          </label>
          {draft.hyaluronidase_lot_id && (
            <label className="field">
              <span>Quantidade de hialuronidase usada (U)</span>
              <input className="input" inputMode="decimal" value={draft.hyaluronidase_amount} onChange={set('hyaluronidase_amount')} required />
            </label>
          )}
        </div>
        {draft.hyaluronidase_lot_id && <p className="field-hint">A quantidade sai do saldo do lote, como numa aplicação.</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            {occlusion ? 'Fechar' : 'Cancelar'}
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Salvando…' : 'Registrar intercorrência'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

const SEVERITY_TONE = { leve: '', moderada: 'warn', grave: 'danger' }
const OUTCOME_LOOK = { acompanhamento: ['warn', Clock], resolvido: ['ok', Check], sequela: ['', Check] }

/** Rosto em traço com a região da intercorrência: o ponto na cor do que foi aplicado e um aro em volta. */
function EventFace({ event, treatment }) {
  const marks = regionMarks(event.region, event.point_key)
  if (!marks.length) return null
  return (
    <div className="event-face violet">
      <LineFace size="small" points={marks.map((mark) => ({ ...mark, treatment }))} title={`Rosto com a região marcada: ${placeOf(event)}`}>
        {marks.map((mark) => (
          <circle key={mark.x} className="event-ring" cx={mark.x * LINE_FACE_BOX.width} cy={mark.y * LINE_FACE_BOX.height} r="58" />
        ))}
      </LineFace>
    </div>
  )
}

/** Uma intercorrência: o que houve, onde, com que produto, e o desfecho à mão para mudar. */
function EventCard({ event, treatment, onChanged, onNotice }) {
  const titleId = useId()
  const [anvisa, setAnvisa] = useState({ on: event.anvisa_notified_on ?? '', protocol: event.anvisa_protocol })
  const [error, setError] = useState(null)
  const [tone, Icon] = OUTCOME_LOOK[event.outcome]
  const anvisaChanged = anvisa.on !== (event.anvisa_notified_on ?? '') || anvisa.protocol !== event.anvisa_protocol

  async function patch(body, notice) {
    setError(null)
    try {
      onChanged(await api.safety.update(event.id, body))
      if (notice) onNotice(notice)
    } catch (err) {
      setError(err)
    }
  }

  async function copySummary() {
    setError(null)
    try {
      await navigator.clipboard.writeText(await api.safety.notivisa(event.id))
      onNotice('Resumo copiado. Cole no formulário do Notivisa.')
    } catch (err) {
      setError(err)
    }
  }

  return (
    <article className="event-card" aria-labelledby={titleId}>
      <header>
        <h3 id={titleId}>{event.kind_label}</h3>
        <p>{onsetText(event.onset_at, new Date())}</p>
        <p className="event-state">
          <span className={`chip ${SEVERITY_TONE[event.severity]}`.trim()}>Gravidade {labelIn(SEVERITIES, event.severity).toLowerCase()}</span>{' '}
          <span className={`chip ${tone}`.trim()}>
            <Icon size={13} strokeWidth={2.4} aria-hidden="true" /> {labelIn(OUTCOMES, event.outcome)}
          </span>
        </p>
      </header>
      <EventFace event={event} treatment={treatment} />
      <dl>
        {factsOf(event).map(([name, text]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <div className="event-actions">
        <ErrorList error={error} />
        <label className="field">
          <span>Desfecho</span>
          <select className="input" value={event.outcome} onChange={(e) => patch({ outcome: e.target.value })}>
            {OUTCOMES.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <details>
          <summary>
            <ChevronRight size={16} aria-hidden="true" /> <span>Notificação à Anvisa: {anvisaText(event)}</span>
          </summary>
          <p>Copie o resumo, cole no formulário do Notivisa e anote aqui a data e o número da notificação.</p>
          <button type="button" className="btn" onClick={copySummary}>
            <ClipboardCopy size={16} aria-hidden="true" /> Copiar resumo para o Notivisa
          </button>
          <div className="event-anvisa">
            <label className="field">
              <span>Notificado à Anvisa em</span>
              <input className="input" type="date" value={anvisa.on} onChange={(e) => setAnvisa({ ...anvisa, on: e.target.value })} />
            </label>
            <label className="field">
              <span>Nº da notificação</span>
              <input className="input" value={anvisa.protocol} maxLength={60} onChange={(e) => setAnvisa({ ...anvisa, protocol: e.target.value })} />
            </label>
            <button
              type="button"
              className="btn soft"
              disabled={!anvisaChanged}
              onClick={() => patch({ anvisa_notified_on: anvisa.on || null, anvisa_protocol: anvisa.protocol }, 'Notificação salva')}
            >
              Salvar notificação
            </button>
          </div>
        </details>
      </div>
    </article>
  )
}

export default function SafetyStep() {
  const { patient, refreshOverview } = useOutletContext()
  const [events, setEvents] = useState(null)
  const [applications, setApplications] = useState([])
  const [lots, setLots] = useState([])
  const [open, setOpen] = useState(null) // 'occlusion' | 'event' | 'end'
  const [protocol, setProtocol] = useProtocol(patient.id)
  const [event, setEvent] = useState(null)
  const [error, setError] = useState(null)
  const [toast, toastNode] = useToast()

  const load = useCallback(() => {
    Promise.all([
      api.safety.list(patient.id),
      api.inventory.traceability(patient.id).catch(() => ({ rows: [] })),
      api.inventory.lots({ available: true }).catch(() => []),
    ])
      .then(([list, trace, available]) => {
        setEvents(openFirst(list))
        setApplications(trace.rows)
        setLots(hyaluronidaseLots(available))
      })
      .catch(setError)
  }, [patient.id])

  useEffect(load, [load])

  if (patient.anonymized_at) {
    return <p className="empty-state">Dados ocultos. Use "Mostrar dados" para ver e registrar intercorrências.</p>
  }

  const treatments = new Map(applications.map((row) => [row.id, row.treatment]))

  return (
    <div className="safety">
      <div className="safety-top">
        <button
          type="button"
          className="occlusion"
          onClick={() => {
            if (!protocol) setProtocol(newProtocol())
            setOpen('occlusion')
          }}
        >
          {protocol ? (
            <span className="figure">
              <Stopwatch since={protocol.startedAt} />
            </span>
          ) : (
            <AlertOctagon size={40} strokeWidth={1.5} aria-hidden="true" />
          )}
          <span>
            <strong>{protocol ? 'Protocolo em andamento' : 'Suspeita de oclusão vascular'}</strong>{' '}
            <span>{protocol ? 'Volta ao passo a passo da oclusão vascular.' : 'Abre o passo a passo e liga o cronômetro.'}</span>
          </span>
        </button>
        {protocol ? (
          <button type="button" className="btn" onClick={() => (untouched(protocol) ? setProtocol(null) : setOpen('end'))}>
            Encerrar sem registrar
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setEvent(newEvent())
              setOpen('event')
            }}
          >
            <Plus size={17} aria-hidden="true" /> Registrar intercorrência
          </button>
        )}
      </div>

      <ErrorList error={error} />
      {!events && !error && <Skeleton rows={2} label="Carregando as intercorrências…" />}
      {events?.length === 0 && (
        <div className="empty-state">
          <h2>Nenhuma intercorrência registrada</h2>
          <p>
            O aviso de oclusão vascular fica sempre aqui em cima, a um toque. Para nódulo, edema, hematoma ou outra reação, use "Registrar
            intercorrência": ela fica ligada ao ponto e ao lote aplicados.
          </p>
        </div>
      )}
      {events?.length > 0 && (
        <section className="event-list" aria-labelledby="event-list">
          <h2 id="event-list">{eventsSentence(events)}</h2>
          {events.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              treatment={treatments.get(event.application_id) ?? 'outro'}
              onNotice={toast}
              onChanged={(updated) => {
                // fica no lugar: reordenar agora tiraria a linha de debaixo do dedo
                setEvents((list) => list.map((x) => (x.id === updated.id ? updated : x)))
                refreshOverview()
              }}
            />
          ))}
        </section>
      )}

      {(open === 'occlusion' || open === 'event') && (
        <EventModal
          patientId={patient.id}
          draft={open === 'occlusion' ? protocol : event}
          onChange={open === 'occlusion' ? setProtocol : setEvent}
          applications={applications}
          lots={lots}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null)
            if (open === 'occlusion') setProtocol(null)
            toast('Intercorrência registrada')
            load()
            refreshOverview()
          }}
        />
      )}
      {open === 'end' && (
        <ConfirmModal
          title="Encerrar o protocolo"
          message="O cronômetro e o que foi marcado se perdem. Para guardar, volte ao protocolo e registre a intercorrência."
          confirmLabel="Encerrar sem registrar"
          danger
          onConfirm={() => setProtocol(null)}
          onClose={() => setOpen(null)}
        />
      )}
      {toastNode}
    </div>
  )
}
