import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import SignaturePad from '../components/SignaturePad'
import Skeleton from '../components/Skeleton'
import { useToast } from '../components/Toast'
import AnamnesisHistory from './AnamnesisHistory'
import { changesSince, progressSentence, saveState } from './anamnesisVersions'
import { shortCode, stamp } from './consentTerms'

/** Como no papel: o traço sobre a linha, o nome e a data embaixo. Com os dados ocultos, nem o nome nem a letra aparecem. */
function SignedPaper({ signature, hidden }) {
  const [image, setImage] = useState(null) // null: chegando; false: não veio
  useEffect(() => {
    if (hidden) return
    let alive = true
    let url
    api.anamnesis
      .signatureUrl(signature.id)
      .then((made) => {
        url = made
        if (alive) setImage(made)
        else URL.revokeObjectURL(made)
      })
      .catch(() => alive && setImage(false))
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [signature.id, hidden])

  const name = (!hidden && signature.signer_name) || 'Nome oculto'
  return (
    <figure className="signed-paper">
      {!hidden && (
        <div className="sig-paper">
          {image && <img src={image} alt={`Assinatura de ${name}`} />}
          {image === false && <p>A imagem da assinatura não carregou. Recarregue a página.</p>}
        </div>
      )}
      <figcaption>
        <strong>{name}</strong>
        <span>Assinado em {stamp(signature.signed_at)}</span>
        <small>
          Código de verificação <code title={signature.document_hash}>{shortCode(signature.document_hash)}</code>
        </small>
      </figcaption>
    </figure>
  )
}

function SignForm({ patient, declaration, next, onSigned }) {
  const pad = useRef(null)
  const [name, setName] = useState(patient.anonymized_at ? '' : patient.full_name)
  const [agree, setAgree] = useState(false)
  const [blank, setBlank] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onSigned(await api.anamnesis.sign(patient.id, { signer_name: name.trim(), signature: pad.current.toDataURL() }))
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="declaration">{declaration}</p>
      <label className="field">
        <span>Nome de quem assina</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={150} />
      </label>
      <SignaturePad padRef={pad} onChange={setBlank} />
      <label className="check">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> O paciente leu a declaração e confirma as
        respostas.
      </label>
      <ErrorList error={error} />
      <div className="signature-actions">
        <button className="btn primary" disabled={busy || blank || !agree || name.trim().length < 2}>
          {busy ? 'Assinando…' : 'Assinar anamnese'}
        </button>
        {next}
      </div>
    </form>
  )
}

/** Assinatura do paciente sobre a versão salva. Alterar a anamnese cria versão nova, que pede assinatura nova. */
function AnamnesisSignature({ patient, version, signature, declaration, dirty, onSigned }) {
  const navigate = useNavigate()
  const waiting = !version || dirty // o paciente assina o que está salvo
  const signed = Boolean(signature) && !waiting
  const next = (
    <button type="button" className="btn" onClick={() => navigate('../prontuario')}>
      Ir para prontuário e termos
    </button>
  )
  return (
    <section id="assinatura" tabIndex={-1} className={`anamnesis-section anamnesis-signature ${signed ? 'signed' : ''}`.trim()} aria-label="Assinatura da anamnese">
      <header>
        <h2>{signed ? 'Assinada pelo paciente' : 'Assinatura do paciente'}</h2>
        {!waiting && <p>{signed ? `Vale para a versão ${version}. Mudar uma resposta pede assinatura nova.` : `O paciente assina a versão ${version}.`}</p>}
      </header>
      {waiting && (
        <p className="muted">
          {version ? 'Há alterações não salvas. Salve a anamnese' : 'Salve a anamnese'} antes de colher a assinatura: o paciente assina a
          versão salva.
        </p>
      )}
      {signed && (
        <div>
          <SignedPaper signature={signature} hidden={patient.anonymized_at != null} />
          {next}
        </div>
      )}
      {!waiting && !signed && (
        <SignForm key={patient.anonymized_at} patient={patient} declaration={declaration} next={next} onSigned={onSigned} />
      )}
    </section>
  )
}

const answersOf = (rows) => Object.fromEntries(rows.map((a) => [a.question_id, { answer: a.answer, detail: a.detail, choices: a.choices }]))
const detailId = (question) => `descricao-${question.id}`
const questionId = (question) => `pergunta-${question.id}`

/** Traz para o meio da tela o que falta e deixa o foco lá: os controles que ficam presos embaixo não cobrem o meio. */
function goTo(id, target) {
  const place = document.getElementById(id)
  place.scrollIntoView({ block: 'center' })
  ;(target ? place.querySelector(target) : place).focus({ preventScroll: true })
}

export default function AnamnesisStep() {
  const { patient, refreshOverview } = useOutletContext()
  const [questions, setQuestions] = useState(null)
  const [saved, setSaved] = useState(null) // o que está guardado no servidor, com as respostas por pergunta
  const [answers, setAnswers] = useState({}) // question_id -> { answer: bool | null, detail, choices }
  const [notes, setNotes] = useState('')
  const [showMissing, setShowMissing] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [toast, toastNode] = useToast()

  useEffect(() => {
    let alive = true
    Promise.all([api.anamnesis.questions(), api.anamnesis.get(patient.id)])
      .then(([qs, found]) => {
        if (!alive) return
        setQuestions(qs)
        setSaved({ ...found, answers: answersOf(found.answers) })
        setAnswers(answersOf(found.answers))
        setNotes(found.notes)
      })
      .catch((err) => alive && setError(err))
    return () => {
      alive = false
    }
  }, [patient.id])

  // Ocultar ou mostrar os dados com a tela aberta: o servidor só manda o nome de quem assinou quando eles estão à mostra.
  // Busca só a assinatura, para não perder o que está sendo escrito.
  const hiddenAt = useRef(patient.anonymized_at)
  useEffect(() => {
    if (hiddenAt.current === patient.anonymized_at) return
    hiddenAt.current = patient.anonymized_at
    api.anamnesis
      .get(patient.id)
      .then(({ signature }) => setSaved((prev) => prev && { ...prev, signature }))
      .catch(setError)
  }, [patient.id, patient.anonymized_at])

  // O progresso conta só as perguntas de saúde: a avaliação pré-procedimento é opcional.
  const health = useMemo(() => (questions ?? []).filter((q) => q.section === 'saude'), [questions])
  const preProcedure = useMemo(() => (questions ?? []).filter((q) => q.section === 'pre_procedimento'), [questions])
  const missing = useMemo(
    () => (questions ?? []).filter((q) => answers[q.id]?.answer && !answers[q.id].detail.trim()),
    [questions, answers],
  )

  const edit = (id, change) => {
    setError(null) // o aviso fala de como estava antes desta mudança
    setAnswers((prev) => ({ ...prev, [id]: change(prev[id]) }))
  }
  const choose = (id, answer) => edit(id, (prev) => ({ answer, detail: answer ? (prev?.detail ?? '') : '' }))
  const describe = (id, detail) => edit(id, (prev) => ({ ...prev, detail }))
  const pick = (id, choices) => edit(id, (prev) => ({ ...prev, choices }))

  /** O aviso do que falta leva até lá: a descrição vazia, a primeira pergunta sem resposta ou a assinatura. */
  function showNext() {
    const unanswered = health.find((q) => !answers[q.id])
    if (missing.length) {
      setShowMissing(true)
      goTo(detailId(missing[0]))
    } else if (unanswered) goTo(questionId(unanswered), '.yesno button')
    else goTo('assinatura')
  }

  async function save() {
    if (missing.length) {
      setError({ messages: ['Descreva a resposta de todas as perguntas marcadas como “Sim”.'] })
      showNext()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const body = {
        notes,
        answers: Object.entries(answers).map(([id, a]) => ({ question_id: Number(id), ...a })),
      }
      const next = await api.anamnesis.save(patient.id, body)
      setSaved({ ...next, answers: answersOf(next.answers) })
      refreshOverview()
      toast(next.version === saved.version ? `Nada mudou: continua a versão ${next.version}` : 'Anamnese salva')
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  if (!questions) return error ? <ErrorList error={error} /> : <Skeleton rows={6} label="Carregando a anamnese…" />

  const { version, signature } = saved
  const answered = health.filter((q) => answers[q.id]).length
  const changes = changesSince(questions, saved, { answers, notes })
  const state = saveState({
    version,
    savedAt: saved.updated_at,
    changes,
    undescribed: missing.length,
    unanswered: health.length - answered,
    signed: Boolean(signature),
  })

  const yesNo = (q) => {
    const current = answers[q.id]
    const invalid = Boolean(showMissing && current?.answer && !current.detail.trim())
    return (
      <div className="question" id={questionId(q)} key={q.id}>
        <p>{q.text}</p>
        <div className="yesno" role="group" aria-label={q.text}>
          <button type="button" className="yes" aria-pressed={current?.answer === true} onClick={() => choose(q.id, true)}>
            Sim
          </button>
          <button type="button" aria-pressed={current?.answer === false} onClick={() => choose(q.id, false)}>
            Não
          </button>
        </div>
        {current?.answer && (
          <div className="detail">
            <label htmlFor={detailId(q)}>{q.detail_prompt}</label>
            <input
              id={detailId(q)}
              className={`input ${invalid ? 'invalid' : ''}`.trim()}
              aria-label={`${q.text} — ${q.detail_prompt}`}
              aria-invalid={invalid}
              value={current.detail}
              maxLength={500}
              onChange={(e) => describe(q.id, e.target.value)}
            />
            {invalid && <p className="field-error">Descreva a resposta.</p>}
          </div>
        )}
        {version && q.section === 'pre_procedimento' && current?.answer == null && <p className="hint">Sem resposta</p>}
      </div>
    )
  }

  const preQuestion = (q) => {
    if (q.kind === 'sim_nao') return yesNo(q)
    const current = answers[q.id]
    const chosen = current?.choices ?? []
    const empty = q.kind === 'texto' ? !current?.detail?.trim() : !chosen.length
    const unanswered = version && empty && <p className="hint">Sem resposta</p>
    if (q.kind === 'texto') {
      return (
        <div className="question open" key={q.id}>
          <label className="field">
            <span>{q.text}</span>
            <textarea className="input" value={current?.detail ?? ''} maxLength={2000} onChange={(e) => describe(q.id, e.target.value)} />
          </label>
          {unanswered}
        </div>
      )
    }
    const single = q.kind === 'escolha_unica'
    return (
      <fieldset className="question choices" key={q.id}>
        <legend>{q.text}</legend>
        {q.options.map((option) => (
          <label key={option}>
            <input
              type={single ? 'radio' : 'checkbox'}
              name={`q${q.id}`}
              checked={chosen.includes(option)}
              onChange={(e) =>
                pick(q.id, single ? [option] : e.target.checked ? [...chosen, option] : chosen.filter((c) => c !== option))
              }
            />
            {option}
          </label>
        ))}
        {single && chosen.length > 0 && (
          <button type="button" className="btn ghost small" onClick={() => pick(q.id, [])}>
            Limpar escolha
          </button>
        )}
        {unanswered}
      </fieldset>
    )
  }

  return (
    <>
      <div className="anamnesis">
        {preProcedure.length > 0 && (
          <section className="anamnesis-section" aria-labelledby="pre-procedimento">
            <header>
              <h2 id="pre-procedimento">Avaliação pré-procedimento</h2>
              <p>Opcional: o que o paciente quer mudar e o resultado que espera.</p>
            </header>
            <div>{preProcedure.map(preQuestion)}</div>
          </section>
        )}

        <section className="anamnesis-section" aria-labelledby="saude">
          <header>
            <h2 id="saude">Saúde</h2>
            <p>{progressSentence(answered, health.length)}</p>
            <div className="progress" aria-hidden="true">
              <i style={{ width: `${(answered / health.length) * 100}%` }} />
            </div>
          </header>
          <div>{health.map(yesNo)}</div>
        </section>

        <section className="anamnesis-section" aria-labelledby="observacoes">
          <header>
            <h2 id="observacoes">Observações gerais</h2>
          </header>
          <textarea
            className="input"
            aria-labelledby="observacoes"
            value={notes}
            onChange={(e) => {
              setError(null)
              setNotes(e.target.value)
            }}
          />
        </section>

        <div className="save-bar">
          <ErrorList error={error} />
          <p>
            <span>
              {state.what}
              <span className="since">{state.since}</span>.
            </span>{' '}
            {state.missing && (
              <button type="button" className="missing" onClick={showNext} title="Ir até lá">
                {state.missing}
              </button>
            )}
          </p>
          <button type="button" className={`btn ${changes || !version ? 'primary' : ''}`.trim()} onClick={save} disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar anamnese'}
          </button>
        </div>
      </div>

      <AnamnesisSignature
        patient={patient}
        version={version}
        signature={signature}
        declaration={saved.declaration}
        dirty={changes > 0}
        onSigned={(next) => {
          setSaved((prev) => ({ ...prev, signature: next.signature }))
          refreshOverview()
          toast('Anamnese assinada')
        }}
      />
      {version && <AnamnesisHistory key={signature?.id ?? 'unsigned'} patientId={patient.id} current={version} />}
      {toastNode}
    </>
  )
}
