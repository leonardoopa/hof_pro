import { Check, FileText, Printer } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useOutletContext } from 'react-router-dom'
import { api } from '../api/client'
import ConfirmModal from '../components/ConfirmModal'
import ErrorList from '../components/ErrorList'
import Modal from '../components/Modal'
import SignaturePad from '../components/SignaturePad'
import Skeleton from '../components/Skeleton'
import { useToast } from '../components/Toast'
import { formatAmount, pointLabel, regionLabel } from '../planning/regions'
import { fmtDate } from '../planning/technique'
import { shortCode, stamp, statusText, termRows, termsSentence, traceDays } from './consentTerms'

function SignModal({ term, patient, onClose, onSigned }) {
  const pad = useRef(null)
  const [name, setName] = useState(patient.anonymized_at ? '' : patient.full_name)
  const [agree, setAgree] = useState(false)
  const [blank, setBlank] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function submit(e) {
    e.preventDefault()
    if (pad.current.isEmpty()) return
    setBusy(true)
    setError(null)
    try {
      onSigned(await api.consent.sign(patient.id, { term_id: term.id, signer_name: name, signature: pad.current.toDataURL() }))
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  return (
    <Modal title={term.title} onClose={onClose} className="sign-modal">
      <form onSubmit={submit} className="sign-form">
        <div className="term-text" tabIndex={0} role="region" aria-label="Texto do termo">
          {term.content}
        </div>
        <label className="field">
          <span>Nome de quem assina</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
        </label>
        <SignaturePad padRef={pad} onChange={setBlank} />
        <label className="check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> Li o termo acima e concordo.
        </label>
        <ErrorList error={error} />
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={busy || blank || !agree || name.trim().length < 2}>
            {busy ? 'Registrando…' : 'Assinar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** row: { term, state, signature } de termRows. main: a assinatura a colher agora, a única em destaque na tela. */
function TermRow({ row, main, onSign, onRevoke }) {
  const { term, state, signature } = row
  const signed = state === 'assinado'
  const action = signed ? 'Nova assinatura' : 'Coletar assinatura'
  return (
    <li className={`term-row ${state} ${term.kind}`}>
      <div className="term-name">
        <strong>{term.title}</strong>
        <span>Versão {term.version}</span>
      </div>
      <p className="term-state">
        {signed && <Check size={16} strokeWidth={2.4} aria-hidden="true" />} {statusText(row)}
      </p>
      <div className="term-actions">
        {signed && term.kind === 'uso_imagem' && (
          <button type="button" className="btn ghost small" onClick={() => onRevoke(signature)}>
            Revogar
          </button>
        )}
        <button
          type="button"
          className={`btn ${main ? 'primary' : signed ? 'ghost small' : ''}`.trim()}
          aria-label={`${action}: ${term.title}`}
          onClick={() => onSign(term)}
        >
          {action}
        </button>
      </div>
    </li>
  )
}

function Signatures({ signatures, onPrint }) {
  if (!signatures.length) {
    return <p className="muted">Nenhuma assinatura ainda. Cada termo assinado fica guardado aqui, com a data e o código que comprova o documento.</p>
  }
  return (
    <table className="table stack signatures-table" aria-label="Assinaturas registradas">
      <thead>
        <tr>
          <th scope="col">Termo</th>
          <th scope="col">Quem assinou</th>
          <th scope="col">Assinado em</th>
          <th scope="col">Código de verificação</th>
          <th scope="col">
            <span className="sr-only">Documento</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {signatures.map((s) => {
          const title = s.title || 'Termo de consentimento'
          return (
            <tr key={s.id}>
              <th scope="row">
                {title} <small>Versão {s.version}</small>
                {s.revoked_at && <small className="revoked">Revogada em {stamp(s.revoked_at)}</small>}
              </th>
              <td>{s.signer_name || 'Nome oculto'}</td>
              <td>{stamp(s.signed_at)}</td>
              <td data-label="Código">
                <code title={s.document_hash}>{shortCode(s.document_hash)}</code>
              </td>
              <td className="main-value">
                <button
                  type="button"
                  className="btn ghost small"
                  aria-label={`Imprimir ${title}, assinado em ${stamp(s.signed_at)}`}
                  onClick={() => onPrint(`/consents/${s.id}/document`)}
                >
                  <Printer size={16} aria-hidden="true" /> Imprimir
                </button>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function Traceability({ rows }) {
  const days = useMemo(() => traceDays(rows), [rows])
  if (!days.length) {
    return (
      <p className="muted">
        Nenhuma aplicação registrada. Quando o plano for marcado como aplicado no <Link to="../planejamento">planejamento</Link>, cada ponto com
        lote entra aqui.
      </p>
    )
  }
  const named = rows.some((r) => pointLabel(r.region, r.point_key)) // ponto marcado à mão não tem nome
  return days.map(({ day, text, rows: uses }) => (
    <article className="trace-day" key={day}>
      <header>
        <h3 className="figure">{day}</h3>
        <p>{text}</p>
      </header>
      <table className="table stack trace-table" aria-label={`Aplicações de ${day}`}>
        <thead>
          <tr>
            <th scope="col">Região</th>
            {named && <th scope="col">Ponto</th>}
            <th scope="col">Produto</th>
            <th scope="col">Lote</th>
            <th scope="col">Validade</th>
            <th scope="col" className="num">
              Quantidade
            </th>
          </tr>
        </thead>
        <tbody>
          {uses.map((r) => (
            <tr key={r.id}>
              <th scope="row">{regionLabel(r.region)}</th>
              {named && <td>{pointLabel(r.region, r.point_key)}</td>}
              <td>{r.product}</td>
              <td data-label="Lote">{r.lot_number}</td>
              <td data-label="Validade">{fmtDate(r.lot_expires_on)}</td>
              <td className="num main-value">
                {formatAmount(r.amount)} {r.unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  ))
}

export default function ConsentStep() {
  const { patient, refreshOverview } = useOutletContext()
  const { pathname } = useLocation()
  const [terms, setTerms] = useState(null)
  const [signatures, setSignatures] = useState([])
  const [trace, setTrace] = useState(null)
  const [error, setError] = useState(null)
  const [signing, setSigning] = useState(null)
  const [revoking, setRevoking] = useState(null) // assinatura a revogar
  const [toast, toastNode] = useToast()

  const load = useCallback(async () => {
    try {
      // Só os termos dos tratamentos do plano (mais o de uso de imagem): o paciente não assina pelo que não vai fazer.
      const [t, s, tr] = await Promise.all([api.consent.patientTerms(patient.id), api.consent.list(patient.id), api.inventory.traceability(patient.id)])
      setTerms(t)
      setSignatures(s)
      setTrace(tr)
    } catch (err) {
      setError(err)
    }
  }, [patient.id])

  useEffect(() => {
    load()
  }, [load, patient.anonymized_at]) // com os dados ocultos, o servidor não manda o nome de quem assinou

  const print = (path) => {
    setError(null)
    api.openPrintable(path).catch(setError)
  }

  async function revoke(signature) {
    try {
      await api.consent.revoke(signature.id)
      await load()
      refreshOverview()
      toast('Autorização revogada')
    } catch (err) {
      setError(err)
    }
  }

  if (!terms) return error ? <ErrorList error={error} /> : <Skeleton rows={5} label="Carregando os termos…" />

  const rows = termRows(terms, signatures)
  const procedure = rows.filter((r) => r.term.kind !== 'uso_imagem')
  const image = rows.filter((r) => r.term.kind === 'uso_imagem')
  const list = (some) => (
    <ul className="term-list">
      {some.map((row, i) => (
        <TermRow
          key={row.term.id}
          row={row}
          main={some === procedure && i === 0 && row.state === 'falta'}
          onSign={setSigning}
          onRevoke={setRevoking}
        />
      ))}
    </ul>
  )

  return (
    <div className="consent">
      <ErrorList error={error} />

      <section aria-labelledby="termos">
        <header>
          <div>
            <h2 id="termos">Termos do procedimento</h2>
            {procedure.length > 0 ? (
              <p>{termsSentence(procedure)}</p>
            ) : (
              <p>
                Nenhum tratamento no plano ainda. O termo de cada tratamento aparece aqui quando ele entra no{' '}
                <Link to="../planejamento">planejamento</Link> com quantidade.
              </p>
            )}
          </div>
          <div className="consent-record">
            <Link className="btn" to="../ficha" state={{ from: pathname }}>
              <FileText size={17} aria-hidden="true" /> Ficha completa
            </Link>
            <p>Anamnese, sessões com mapa, lotes e termos num documento só, para imprimir ou entregar.</p>
          </div>
        </header>
        {procedure.length > 0 && list(procedure)}
      </section>

      <section aria-labelledby="uso-imagem">
        <header>
          <div>
            <h2 id="uso-imagem">Uso de imagem</h2>
            <p>Autorização para divulgar as fotos do tratamento. É opcional e separada do procedimento: recusar não muda o atendimento.</p>
          </div>
        </header>
        {list(image)}
      </section>

      <section aria-labelledby="assinaturas">
        <header>
          <h2 id="assinaturas">Assinaturas registradas</h2>
        </header>
        <Signatures signatures={signatures} onPrint={print} />
      </section>

      <section aria-labelledby="rastreabilidade">
        <header>
          <div>
            <h2 id="rastreabilidade">Rastreabilidade</h2>
            <p>Produto, lote e validade de cada ponto aplicado.</p>
          </div>
          <button type="button" className="btn" onClick={() => print(`/patients/${patient.id}/traceability/print`)}>
            <Printer size={17} aria-hidden="true" /> Cartão de rastreabilidade
          </button>
        </header>
        <Traceability rows={trace.rows} />
      </section>

      {signing && (
        <SignModal
          term={signing}
          patient={patient}
          onClose={() => setSigning(null)}
          onSigned={() => {
            setSigning(null)
            load()
            refreshOverview()
            toast('Assinatura registrada')
          }}
        />
      )}
      {revoking && (
        <ConfirmModal
          title="Revogar autorização"
          message="Revogar a autorização de uso de imagem? O material deixa de poder ser divulgado."
          confirmLabel="Revogar"
          danger
          onConfirm={() => revoke(revoking)}
          onClose={() => setRevoking(null)}
        />
      )}
      {toastNode}
    </div>
  )
}
