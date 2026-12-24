import { ArrowLeftRight, Camera, EyeOff, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import LineFace from '../components/LineFace'
import Skeleton from '../components/Skeleton'
import { useToast } from '../components/Toast'
import CameraCapture from '../planning/CameraCapture'
import { detectFace } from '../planning/faceLandmarks'
import { daysBetween, ddmmyyyy, hhmm, span } from '../today/dates'
import { eyeCenters } from './alignment'
import '../styles/evolution.css'
import CompareStage from './CompareStage'
import { FOCUS, compareView } from './framing'
import LabelPhotos, { LABEL_CAMERA, LABEL_KIND } from './LabelPhotos'
import ShareArt from './ShareArt'

const KINDS = [
  { value: 'frontal', label: 'Frontal' },
  { value: 'perfil_direito', label: 'Perfil direito' },
  { value: 'perfil_esquerdo', label: 'Perfil esquerdo' },
  { value: 'outra', label: 'Outra' },
]
const kindLabel = (kind) => KINDS.find((k) => k.value === kind)?.label ?? kind
// A etiqueta do produto não é foto do rosto: fica na própria seção e fora da comparação.
const isFace = (p) => p.kind !== LABEL_KIND

const photoLabel = (p) => `${kindLabel(p.kind)}, ${ddmmyyyy(p.created_at)} às ${hhmm(p.created_at)}`

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = url
  })
}

/** Baixa a foto (rota autenticada) e detecta o rosto no navegador. status: loading | ready | error. */
function usePhotoData(photoId) {
  const [data, setData] = useState({ id: null, status: 'loading' })

  useEffect(() => {
    if (photoId == null) return
    let alive = true
    let url
    ;(async () => {
      try {
        url = await api.photos.objectUrl(photoId)
        const img = await loadImage(url)
        const photo = { id: photoId, status: 'ready', img, w: img.naturalWidth, h: img.naturalHeight }
        if (alive) setData({ ...photo, eyes: null, detect: 'running' })
        let eyes = null
        let detect = 'none'
        try {
          eyes = eyeCenters(await detectFace(img), photo.w, photo.h)
          detect = eyes ? 'found' : 'none'
        } catch {
          detect = 'error'
        }
        if (alive) setData({ ...photo, eyes, detect })
      } catch {
        if (alive) setData({ id: photoId, status: 'error' })
      }
    })()
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [photoId])

  return photoId == null || data.id !== photoId ? { status: 'loading' } : data
}

/** Por que as fotos estão ou não alinhadas. */
function alignNote({ align, aligned, before, after }) {
  if (!align) return 'As fotos aparecem inteiras, como foram tiradas.'
  if (aligned) return 'Alinhadas pelos olhos, no mesmo tamanho e no mesmo nível.'
  if (before.detect === 'running' || after.detect === 'running') return 'Procurando o rosto nas fotos…'
  if (before.detect === 'error' || after.detect === 'error') return 'Sem conexão para detectar o rosto: as fotos não estão alinhadas.'
  return 'Não encontrei o rosto em uma das fotos: elas não estão alinhadas.'
}

/** Fotos trocadas: a comparação mente. Avisa e desfaz com um toque. */
function Swapped({ onSwap }) {
  return (
    <div className="alert warn evo-swapped">
      <span>A foto de "Depois" é mais antiga que a de "Antes".</span>
      <button type="button" className="btn small" onClick={onSwap}>
        <ArrowLeftRight size={15} aria-hidden="true" /> Inverter
      </button>
    </div>
  )
}

function Interval({ days }) {
  if (days === 0) return <p className="evo-interval">As duas fotos são do mesmo dia.</p>
  return (
    <p className="evo-interval">
      <strong className="figure">{span(days)}</strong> entre as duas fotos
    </p>
  )
}

/** Sem duas fotos: o que vai aparecer aqui e como começar. */
function EmptyPair({ count, children }) {
  return (
    <div className="evo-empty">
      <div className="evo-empty-faces" aria-hidden="true">
        {['Antes', 'Depois'].map((label, i) => (
          <figure key={label} className={i < count ? 'has' : ''}>
            <LineFace size="medium" />
            <figcaption>{label}</figcaption>
          </figure>
        ))}
      </div>
      <div className="evo-side">
        <h2>Comparação antes e depois</h2>
        <p>{count === 0 ? 'Este paciente ainda não tem fotos.' : 'Este paciente tem apenas uma foto.'}</p>
        <p className="muted">
          Com duas fotos na mesma pose, elas se alinham pelo rosto aqui, lado a lado, e viram a arte de antes e depois.
        </p>
        {children}
      </div>
    </div>
  )
}

export default function EvolutionPage() {
  const { patient, overview, refreshOverview } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const publishing = params.get('modo') === 'publicar'
  const [photos, setPhotos] = useState(null)
  const [error, setError] = useState(null)
  const [beforeId, setBeforeId] = useState(null)
  const [afterId, setAfterId] = useState(null)
  const [align, setAlign] = useState(true)
  const [focus, setFocus] = useState(FOCUS[0].key)
  const [uploadKind, setUploadKind] = useState('frontal')
  const [camera, setCamera] = useState(null) // tipo da foto que a câmera aberta vai enviar
  const [busy, setBusy] = useState(false)
  const [toast, toastNode] = useToast()
  const fileInput = useRef(null)
  const fileKind = useRef(null) // tipo escolhido pelo botão que abriu o seletor de arquivo

  function pickFile(kind) {
    fileKind.current = kind
    fileInput.current.click()
  }

  function pickDefaults(list) {
    // A API devolve da mais nova para a mais antiga: "depois" = mais nova, "antes" = mais antiga do mesmo tipo.
    const newest = list[0]
    const oldest = [...list].reverse().find((p) => p.kind === newest?.kind && p.id !== newest.id) ?? list[1]
    setAfterId(newest?.id ?? null)
    setBeforeId(oldest?.id ?? null)
  }

  useEffect(() => {
    if (patient.anonymized_at) return
    let alive = true
    setPhotos(null)
    api.photos
      .list(patient.id)
      .then((list) => {
        if (!alive) return
        setPhotos(list)
        pickDefaults(list.filter(isFace))
      })
      .catch((err) => alive && setError(err))
    return () => {
      alive = false
    }
  }, [patient.id, patient.anonymized_at])

  async function upload(file, kind) {
    setBusy(true)
    setError(null)
    try {
      const meta = await api.photos.upload(patient.id, file, kind)
      setPhotos((list) => [meta, ...(list ?? [])])
      if (kind === LABEL_KIND) {
        toast('Etiqueta adicionada.')
      } else {
        setBeforeId((id) => id ?? afterId) // até aqui só havia uma foto: ela vira o "antes"
        setAfterId(meta.id) // a foto nova entra como "depois"
        toast('Foto adicionada.')
      }
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const facePhotos = photos?.filter(isFace) ?? []
  const labelPhotos = photos?.filter((p) => !isFace(p)) ?? []
  const before = usePhotoData(beforeId)
  const after = usePhotoData(afterId)
  const ready = before.status === 'ready' && after.status === 'ready'
  const beforeMeta = photos?.find((p) => p.id === beforeId)
  const afterMeta = photos?.find((p) => p.id === afterId)
  const faces = ready && Boolean(before.eyes && after.eyes)
  const thirds = faces && (align || publishing) // o recorte por terço parte dos olhos das duas fotos
  const shown = thirds ? focus : FOCUS[0].key
  const view = useMemo(() => ready && compareView(before, after, { align, focus: shown }), [ready, before, after, align, shown])

  if (patient.anonymized_at) {
    return (
      <div className="empty-state">
        <EyeOff size={28} />
        <h2>Fotos ocultas</h2>
        <p>As fotos continuam guardadas. Use "Mostrar dados" para vê-las.</p>
      </div>
    )
  }
  if (error && !photos) return <ErrorList error={error} />
  if (!photos) return <Skeleton label="Carregando as fotos…" />

  const newPhoto = (
    <div className="evo-new">
      <label className="field">
        <span>Tipo da nova foto</span>
        <select className="input" value={uploadKind} onChange={(e) => setUploadKind(e.target.value)}>
          {KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="btn" onClick={() => setCamera(uploadKind)} disabled={busy}>
        <Camera size={17} aria-hidden="true" /> Tirar foto
      </button>
      <button type="button" className="btn" onClick={() => pickFile(uploadKind)} disabled={busy}>
        <Upload size={17} aria-hidden="true" /> Enviar foto
      </button>
    </div>
  )

  const pickers = (
    <div className="evo-pickers">
      {[
        ['Antes', beforeId, setBeforeId],
        ['Depois', afterId, setAfterId],
      ].map(([label, value, set]) => (
        <div key={label} className="field">
          <label htmlFor={`evo-${label}`}>{label}</label>
          <select id={`evo-${label}`} className="input" value={value ?? ''} onChange={(e) => set(Number(e.target.value))}>
            {facePhotos.map((p) => (
              <option key={p.id} value={p.id}>
                {photoLabel(p)}
              </option>
            ))}
          </select>
        </div>
      ))}
      {beforeMeta && afterMeta && beforeMeta.kind !== afterMeta.kind && (
        <div className="alert warn">
          As fotos são de tipos diferentes ({kindLabel(beforeMeta.kind)} e {kindLabel(afterMeta.kind)}). O alinhamento pelos
          olhos funciona melhor com duas fotos frontais.
        </div>
      )}
    </div>
  )

  const focusPicker = (
    <div className="evo-focus">
      <span id="evo-focus">Mostrar</span>
      <div className="filters" role="group" aria-labelledby="evo-focus">
        {FOCUS.map((f) => (
          <button
            key={f.key}
            type="button"
            className="filter"
            aria-pressed={shown === f.key}
            disabled={f.key !== FOCUS[0].key && !thirds}
            onClick={() => setFocus(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>
      {ready && !faces && before.detect !== 'running' && after.detect !== 'running' && (
        <p className="field-hint">Os terços precisam do rosto detectado nas duas fotos.</p>
      )}
    </div>
  )

  const days = beforeMeta && afterMeta ? daysBetween(new Date(beforeMeta.created_at), new Date(afterMeta.created_at)) : 0
  const swapped = days < 0 && (
    <Swapped
      onSwap={() => {
        setBeforeId(afterId)
        setAfterId(beforeId)
      }}
    />
  )
  const failed = before.status === 'error' || after.status === 'error'

  return (
    <div className="evolution">
      <ErrorList error={error} />
      {/* Um só seletor de arquivo para as fotos do rosto e as etiquetas: o botão que o abre define o tipo. */}
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) upload(file, fileKind.current ?? uploadKind)
        }}
      />

      {facePhotos.length < 2 ? (
        <EmptyPair count={facePhotos.length}>{newPhoto}</EmptyPair>
      ) : (
        <div className="evo">
          <div className="yesno evo-mode" role="group" aria-label="O que fazer com as fotos">
            {[
              ['Comparar', false],
              ['Publicar', true],
            ].map(([label, value]) => (
              <button
                key={label}
                type="button"
                aria-pressed={publishing === value}
                onClick={() => setParams(value ? { modo: 'publicar' } : {}, { replace: true })}
              >
                {label}
              </button>
            ))}
          </div>

          {!ready ? (
            <>
              <div className="evo-stage" aria-live="polite">
                {failed ? <p className="alert error">Não foi possível carregar uma das fotos.</p> : <p className="muted">Carregando as fotos…</p>}
              </div>
              <div className="evo-side">{pickers}</div>
            </>
          ) : publishing ? (
            <ShareArt
              patient={patient}
              overview={overview}
              before={before}
              after={after}
              metas={[beforeMeta, afterMeta]}
              focus={shown}
              onChanged={refreshOverview}
              toast={toast}
            >
              {swapped}
              {focusPicker}
            </ShareArt>
          ) : (
            <>
              <div className="evo-stage">
                <CompareStage before={before} after={after} view={view} />
              </div>
              <div className="evo-side">
                {swapped || <Interval days={days} />}
                {pickers}
                {focusPicker}
                <label className="check">
                  <input type="checkbox" checked={align} onChange={(e) => setAlign(e.target.checked)} /> Alinhar pelo rosto
                </label>
                <p className="field-hint" aria-live="polite">
                  {alignNote({ align, aligned: view.aligned, before, after })}
                </p>
                {newPhoto}
              </div>
            </>
          )}
        </div>
      )}

      <LabelPhotos
        photos={labelPhotos}
        busy={busy}
        onUpload={() => pickFile(LABEL_KIND)}
        onCamera={() => setCamera(LABEL_KIND)}
      />

      {camera && (
        <CameraCapture
          {...(camera === LABEL_KIND ? LABEL_CAMERA : {})}
          onClose={() => setCamera(null)}
          onCapture={(file) => {
            setCamera(null)
            upload(file, camera)
          }}
        />
      )}
      {toastNode}
    </div>
  )
}
