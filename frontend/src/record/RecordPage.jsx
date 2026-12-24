import { ChevronLeft, Printer } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { api } from '../api/client'
import ClinicalAlerts from '../components/ClinicalAlerts'
import ErrorList from '../components/ErrorList'
import LineFace from '../components/LineFace'
import ProfileModal from '../components/ProfileModal'
import { SheetHead, SheetSign } from '../components/Sheet'
import Skeleton from '../components/Skeleton'
import { pageRule, usePrintTitle } from '../components/print'
import { kindLabel } from '../evolution/photoKinds'
import { OUTCOMES, SEVERITIES, SIGNS, labelIn } from '../pages/adverseEvents'
import { ageFrom } from '../pages/age'
import { formatCpf } from '../pages/cpf'
import { faceMapPoints } from '../planning/faceMap'
import { byTreatment, formatAmount, pointLabel, regionLabel } from '../planning/regions'
import { fmtDate } from '../planning/technique'
import { ddmmyyyy, hhmm, longDate } from '../today/dates'
import { allPoints, answerRows, pointGroups, sessionsSentence } from './record'
import '../styles/record.css'

const when = (iso) => `${ddmmyyyy(iso)}, às ${hhmm(iso)}`
const pointCount = (n, what) => `${n} ${n === 1 ? `ponto ${what}` : `pontos ${what}s`}`

/** Fotos baixadas só quando a pessoa pede: { id: url } quando todas chegaram. */
function usePhotos(photos, wanted, onError) {
  const [urls, setUrls] = useState(null)
  useEffect(() => {
    if (!wanted || !photos?.length) return
    let alive = true
    const made = []
    Promise.all(
      photos.map(async (photo) => {
        const url = await api.photos.objectUrl(photo.id)
        made.push(url)
        const img = new Image()
        img.src = url
        await img.decode() // pronta para o papel antes de liberar o botão de imprimir
        return [photo.id, url]
      }),
    )
      .then((pairs) => alive && setUrls(Object.fromEntries(pairs)))
      .catch((err) => alive && onError(err))
    return () => {
      alive = false
      setUrls(null)
      made.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [photos, wanted, onError])
  return urls
}

function Section({ title, children }) {
  return (
    <section className="sheet-section" aria-label={title}>
      <h2>{title}</h2>
      {children}
    </section>
  )
}

function Anamnesis({ version }) {
  if (!version) return <p className="muted">Não preenchida.</p>
  const { told, denied } = answerRows(version.answers)
  const { signature } = version
  return (
    <>
      <p className="muted">
        Versão {version.number}, salva em {when(version.saved_at)}, por {version.saved_by}.{' '}
        {signature
          ? `Assinada ${signature.signer_name ? `por ${signature.signer_name} ` : ''}em ${when(signature.signed_at)}. Código de verificação: ${signature.document_hash.slice(0, 12)}.`
          : 'Ainda sem a assinatura do paciente.'}
      </p>
      {told.length > 0 && (
        <dl className="record-answers">
          {told.map(([question, answer]) => (
            <div key={question}>
              <dt>{question}</dt>
              <dd>{answer}</dd>
            </div>
          ))}
        </dl>
      )}
      {denied.length > 0 && (
        <>
          <h3>Respondeu “não”</h3>
          <ul className="record-denied">
            {denied.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </>
      )}
      {version.notes && (
        <>
          <h3>Observações</h3>
          <p className="record-text">{version.notes}</p>
        </>
      )}
    </>
  )
}

/** Uma sessão: o rosto com os pontos dela ao lado de produto, lote, técnica e dose. */
function Session({ session, state = 'aplicado', noLot }) {
  const day = longDate(session.at)
  const points = faceMapPoints(session.map)
  return (
    <article className={`record-session ${points.length ? '' : 'no-face'}`.trim()} aria-label={day}>
      {points.length > 0 && <LineFace size="small" points={points} title={pointCount(points.length, state)} />}
      <div>
        <h3 className="figure">{day}</h3>
        {session.title && <p>{session.title}</p>}
        <table className="table stack">
          <caption className="sr-only">
            Pontos de {day}: região, dose de cada ponto, técnica e quantidade
          </caption>
          <thead>
            <tr>
              <th>Região</th>
              <th>Pontos</th>
              <th>Técnica</th>
              <th className="num">Quantidade</th>
            </tr>
          </thead>
          {pointGroups(session).map((group) => (
            <tbody key={group.key}>
              <tr className="record-group">
                <th scope="rowgroup" colSpan={3}>
                  <i className="t-dot" style={{ '--c': group.color }} aria-hidden="true" /> {group.label}
                  {group.source !== null && <small>{group.source || noLot}</small>}
                </th>
                <td className="num main-value">{group.total}</td>
              </tr>
              {group.rows.map((row, i) => (
                <tr key={i}>
                  <td>
                    {row.region}
                    {group.source === null && <small>{row.source || noLot}</small>}
                  </td>
                  <td>{row.detail}</td>
                  <td>{row.technique}</td>
                  <td className="num main-value">{group.rows.length > 1 && row.amount}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
        {session.notes && <p className="record-text">{session.notes}</p>}
      </div>
    </article>
  )
}

function Terms({ consents }) {
  if (!consents.length) return <p className="muted">Nenhum termo assinado.</p>
  return (
    <>
      <table className="table stack">
        <thead>
          <tr>
            <th>Termo</th>
            <th>Assinado por</th>
            <th>Quando</th>
            <th>Código de verificação</th>
          </tr>
        </thead>
        <tbody>
          {consents.map((term) => (
            <tr key={term.id}>
              <td>
                {term.title || 'Termo de consentimento'}
                <small>Versão {term.version}</small>
              </td>
              <td>{term.signer_name || 'Nome oculto'}</td>
              <td>
                {when(term.signed_at)}
                {term.revoked_at && <small>Revogado em {when(term.revoked_at)}</small>}
              </td>
              <td data-label="Código">
                <code>{term.document_hash.slice(0, 12)}</code>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">O texto integral de cada termo, com a imagem da assinatura, é impresso na etapa Prontuário e Termos.</p>
    </>
  )
}

function Events({ events }) {
  if (!events.length) return <p>Nenhuma intercorrência registrada.</p>
  return (
    <ul className="record-events">
      {events.map((e) => {
        const place = e.region && [regionLabel(e.region), pointLabel(e.region, e.point_key)].filter(Boolean).join(', ')
        const facts = [
          ['Local', place],
          ['Produto', e.lot_label.replaceAll(' · ', ', ')],
          ['Sinais', e.signs.map((s) => labelIn(SIGNS, s)).join(', ')],
          ['Descrição', e.description],
          ['Conduta', e.conduct],
          ['Hialuronidase', e.hyaluronidase_amount && `${formatAmount(e.hyaluronidase_amount)} U, ${e.hyaluronidase_label.replaceAll(' · ', ', ')}`],
          ['Anvisa', e.anvisa_notified_on && `Notificada em ${fmtDate(e.anvisa_notified_on)}${e.anvisa_protocol ? `, protocolo ${e.anvisa_protocol}` : ''}`],
        ].filter(([, text]) => text)
        return (
          <li key={e.id}>
            <h3>{e.kind_label}</h3>
            <p>
              Início em {when(e.onset_at)}. Gravidade: {labelIn(SEVERITIES, e.severity).toLowerCase()}. Desfecho:{' '}
              {labelIn(OUTCOMES, e.outcome).toLowerCase()}.
            </p>
            <dl className="record-answers">
              {facts.map(([name, text]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </li>
        )
      })}
    </ul>
  )
}

/** Ficha completa: anamnese, sessões com mapa, lotes, termos e intercorrências num documento para imprimir ou entregar. */
export default function RecordPage() {
  const { patientId } = useParams()
  const back = useLocation().state?.from ?? `/pacientes/${patientId}`
  const [record, setRecord] = useState(null)
  const [error, setError] = useState(null)
  const [withPhotos, setWithPhotos] = useState(false)
  const [editing, setEditing] = useState(false)

  const load = useCallback(() => api.patients.record(patientId).then(setRecord, setError), [patientId])
  useEffect(() => {
    document.title = 'Ficha completa | HOF PRO'
    load()
  }, [load])
  const failed = useCallback((err) => {
    setError(err)
    setWithPhotos(false)
  }, [])
  const urls = usePhotos(record?.photos, withPhotos, failed)
  const printed = record && `Ficha de ${record.patient.full_name}`
  usePrintTitle(printed)

  if (!record) {
    return (
      <div className="record-page">
        <main className="sheet">
          {error ? (
            <>
              <ErrorList error={error} />
              <Link className="btn" to="/pacientes">
                Ver pacientes
              </Link>
            </>
          ) : (
            <Skeleton rows={6} />
          )}
        </main>
      </div>
    )
  }

  const { patient, professional, sessions, planned, photos } = record
  const hidden = patient.anonymized_at != null
  const applied = allPoints(sessions)
  const contact = [
    ['Nascimento', patient.birth_date && `${fmtDate(patient.birth_date)}, ${ageFrom(patient.birth_date)} anos`],
    ['CPF', patient.cpf && formatCpf(patient.cpf)],
    ['Telefone', patient.phone],
    ['E-mail', patient.email],
  ].filter(([, text]) => text)

  return (
    <div className="record-page">
      <style>{pageRule(printed)}</style>
      <header className="record-bar">
        <Link className="btn ghost" to={back} aria-label="Voltar ao paciente">
          <ChevronLeft size={18} /> <span>Voltar ao paciente</span>
        </Link>
        {photos.length > 0 && (
          <label className="check">
            <input type="checkbox" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} />
            {photos.length === 1 ? 'Incluir a foto' : `Incluir as ${photos.length} fotos`}
          </label>
        )}
        <button type="button" className="btn primary" onClick={() => window.print()} disabled={withPhotos && !urls}>
          <Printer size={17} /> Imprimir ou salvar em PDF
        </button>
      </header>

      <div className="record-notes">
        <ErrorList error={error} />
        {!professional.license_number && (
          <div className="alert warn">
            <p>Falta o seu registro no CRO: ele identifica quem assina o documento.</p>
            <button type="button" className="btn small" onClick={() => setEditing(true)}>
              Completar meu perfil
            </button>
          </div>
        )}
      </div>

      <main className="sheet">
        <SheetHead
          professional={professional}
          issued={record.issued_at}
          name={patient.full_name}
          face={!hidden && { points: applied, title: applied.length ? pointCount(applied.length, 'aplicado') : undefined }}
        >
          {contact.length > 0 && (
            <dl className="sheet-facts">
              {contact.map(([name, text]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          )}
          {hidden && <p className="muted">Nome, contato, observações, fotos e mapas ficam fora deste documento enquanto os dados estiverem ocultos.</p>}
          <ClinicalAlerts overview={{ anamnesis: record.anamnesis ? 'salva' : 'ausente', alerts: record.alerts }} patientId={patient.id} full />
          <p className="sheet-lead">{sessionsSentence(sessions)}</p>
          {byTreatment(applied).length > 1 && (
            <ul className="record-legend">
              {byTreatment(applied).map(({ key, label, color }) => (
                <li key={key}>
                  <i className="t-dot" style={{ '--c': color }} aria-hidden="true" /> {label}
                </li>
              ))}
            </ul>
          )}
        </SheetHead>

        {patient.notes && (
          <Section title="Observações do cadastro">
            <p className="record-text">{patient.notes}</p>
          </Section>
        )}
        <Section title="Anamnese">
          <Anamnesis version={record.anamnesis} />
        </Section>
        {sessions.length > 0 && (
          <Section title="Sessões aplicadas">
            {sessions.map((session, i) => (
              <Session key={i} session={session} noLot="Sem lote registrado" />
            ))}
          </Section>
        )}
        {planned?.points.length > 0 && (
          <Section title="Planejado, ainda não aplicado">
            <Session session={planned} state="planejado" noLot="Lote a definir" />
          </Section>
        )}
        <Section title="Termos assinados">
          <Terms consents={record.consents} />
        </Section>
        <Section title="Intercorrências">
          <Events events={record.adverse_events} />
        </Section>
        {urls && (
          <Section title="Fotos">
            <ul className="record-photos">
              {photos.map((photo) => (
                <li key={photo.id}>
                  <img src={urls[photo.id]} alt={`${kindLabel(photo.kind)}, ${ddmmyyyy(photo.created_at)}`} />
                  {kindLabel(photo.kind)}, {ddmmyyyy(photo.created_at)}
                </li>
              ))}
            </ul>
          </Section>
        )}
        <SheetSign professional={professional} />
      </main>

      {editing && <ProfileModal onClose={() => setEditing(false)} onSaved={load} />}
    </div>
  )
}
